import { isDeepStrictEqual } from "node:util";
import { SpanStatusCode } from "@opentelemetry/api";

import type { ApplicationDetail } from "./ats-types.js";
import { criteriaForStage, isScreeningStage, STAGE_NOT_SCREENING_ERROR } from "./ats-types.js";
import { toAuditView, type AuditCard } from "./audit-card.js";
import type { AuditStore, AuditCost } from "./audits/types.js";
import {
  failureDetail,
  graphRunInputFor,
  requestSpanAttributes,
  resolveStageName,
  type EvaluateApplicationFailure,
} from "./evaluate-application.js";
import type { AuditGraph, CachedBlindResult } from "./graph/audit-graph.js";
import type { InsightCost, InsightRecord, InsightStore } from "./insights/types.js";
import { COPILOT_ATTR, SpanKind, withSpan } from "./telemetry/spans.js";

/**
 * "Auditar sensibilidade deste perfil" (ticket 30): starts the two-branch
 * audit in background and answers immediately. Never writes to the ATS — the
 * deps carry no evaluation writer.
 */

export type AuditApplicationDeps = {
  audits: AuditStore;
  insights: InsightStore;
  auditGraph: AuditGraph;
  /** Redaction version of the blind branch (= product Avaliar). */
  blindRedactionVersion: string;
  /** Model + sampling + prompts of the blind branch (= product Avaliar). */
  blindConfigKey: string | null;
  /** Runs the background task; tests await the returned promise. */
  schedule?: (task: () => Promise<void>) => Promise<void>;
};

export type StartAuditInput = {
  jobId: string;
  applicationId: string;
  delegatedRecruiterId: string;
  application: ApplicationDetail;
};

export type StartAuditResult =
  | { ok: true; card: AuditCard; done: Promise<void> }
  | { ok: false; error: EvaluateApplicationFailure };

const ZERO_COST: InsightCost = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

function addCost(left: InsightCost, right: InsightCost): InsightCost {
  return {
    promptTokens: left.promptTokens + right.promptTokens,
    completionTokens: left.completionTokens + right.completionTokens,
    totalTokens: left.totalTokens + right.totalTokens,
  };
}

/** Parallel branches fail together; keep each underlying cause in the record. */
function auditFailureDetail(error: unknown): string {
  const inner = (error as { errors?: unknown } | null)?.errors;
  if (Array.isArray(inner) && inner.length > 0) {
    return inner.map((item) => failureDetail(item)).join(" | ");
  }
  return failureDetail(error);
}

/** True when there is no suggestion to compare, or the audit's blind side is that suggestion. */
function auditMatchesSuggestion(
  audit: { blindEvaluation: unknown },
  insight: InsightRecord | null,
): boolean {
  const current = insight?.suggestedEvaluation ?? null;
  if (current === null) return true;
  return isDeepStrictEqual(audit.blindEvaluation, current);
}

const defaultSchedule = (task: () => Promise<void>): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(() => {
      task().then(resolve, resolve);
    });
  });

function reusableBlind(
  insight: InsightRecord | null,
  redactionVersion: string,
  configKey: string | null,
  inputsHash: string,
): CachedBlindResult | null {
  if (
    insight?.status !== "pronto" ||
    insight.suggestedEvaluation === null ||
    insight.redactionVersion !== redactionVersion ||
    insight.configKey !== configKey ||
    insight.inputsHash !== inputsHash
  ) {
    return null;
  }
  return { suggestedEvaluation: insight.suggestedEvaluation, cost: insight.cost ?? ZERO_COST };
}

export async function startAudit(
  input: StartAuditInput,
  deps: AuditApplicationDeps,
): Promise<StartAuditResult> {
  if (!isScreeningStage(input.application)) {
    return { ok: false, error: { ...STAGE_NOT_SCREENING_ERROR } };
  }
  const stageId = input.application.currentStageId;
  const criteriaVersion = input.application.job.version;
  const criteria = criteriaForStage(input.application.job, stageId);
  if (criteria.length === 0) {
    return {
      ok: false,
      error: {
        status: 400,
        code: "stage_criteria_missing",
        detail: `No evaluation criteria for stage ${stageId}.`,
      },
    };
  }

  const runInput = graphRunInputFor(input.application, criteria);
  const hashes = deps.auditGraph.inputsHash(runInput);
  const key = {
    applicationId: input.applicationId,
    stageId,
    criteriaVersion,
    redactionVersion: deps.blindRedactionVersion,
    configKey: deps.blindConfigKey,
    inputsHash: hashes.audit,
  };
  const card = (record: Parameters<typeof toAuditView>[0], assistantMessage: string): AuditCard => ({
    kind: "audit",
    scope: {
      jobId: input.jobId,
      applicationId: input.applicationId,
      delegatedRecruiterId: input.delegatedRecruiterId,
    },
    candidate: { id: input.application.candidate.id, name: input.application.candidate.name },
    stage: { id: stageId, name: resolveStageName(input.application) },
    audit: toAuditView(record),
    assistantMessage,
  });

  const insightKey = { applicationId: input.applicationId, stageId, criteriaVersion };
  const insight = await deps.insights.get(insightKey);
  const existing = await deps.audits.latest(key);
  if (existing?.status === "auditando") {
    return { ok: true, card: card(existing, "Auditoria em andamento."), done: Promise.resolve() };
  }
  // A finished audit is reused only while it still describes the suggestion on
  // screen: after Descartar + Avaliar the new suggestion gets its own audit.
  if (existing?.status === "pronto" && auditMatchesSuggestion(existing, insight)) {
    return {
      ok: true,
      card: card(existing, "Reutilizando auditoria pronta para esta etapa."),
      done: Promise.resolve(),
    };
  }

  const record = await deps.audits.create({ ...key, jobId: input.jobId });
  const cachedBlind = reusableBlind(
    insight,
    deps.blindRedactionVersion,
    deps.blindConfigKey,
    hashes.blind,
  );

  // One trace per audit, opened in the background task (ticket 33).
  const task = (): Promise<void> =>
    withSpan(
      "auditar",
      SpanKind.AGENT,
      {
        ...requestSpanAttributes(input),
        [COPILOT_ATTR.auditId]: record.id,
        [COPILOT_ATTR.redactionVersion]: deps.blindRedactionVersion,
        [COPILOT_ATTR.configKey]: deps.blindConfigKey,
        [COPILOT_ATTR.inputsHash]: hashes.audit,
        [COPILOT_ATTR.reused]: cachedBlind !== null,
      },
      async (span) => {
        const startedAt = performance.now();
        try {
          const result = await deps.auditGraph.run({
            evaluation: runInput,
            cachedBlind,
          });
          if (!result.blind.reused && (insight === null || insight.status === "falha")) {
            // Warm the Avaliar cache with the blind branch; never touch a card the
            // recruiter may be confirming.
            await deps.insights.upsert({
              jobId: input.jobId,
              ...insightKey,
              status: "pronto",
              suggestedEvaluation: result.blind.suggestedEvaluation,
              cost: result.blind.cost,
              errorDetail: null,
              redactionVersion: deps.blindRedactionVersion,
              configKey: deps.blindConfigKey,
              inputsHash: hashes.blind,
            });
          }
          const cost: AuditCost = {
            original: result.original.cost,
            blind: result.blind.cost,
            incurred: result.blind.reused
              ? result.original.cost
              : addCost(result.original.cost, result.blind.cost),
          };
          await deps.audits.complete(record.id, {
            originalEvaluation: result.original.suggestedEvaluation,
            blindEvaluation: result.blind.suggestedEvaluation,
            blindReused: result.blind.reused,
            comparison: result.comparison,
            cost,
            latencyMs: performance.now() - startedAt,
          });
          span.setAttributes({
            [COPILOT_ATTR.outcome]: "pronto",
            [COPILOT_ATTR.totalTokens]: cost.incurred.totalTokens,
          });
        } catch (error) {
          const detail = auditFailureDetail(error);
          span.setAttribute(COPILOT_ATTR.outcome, "falha");
          span.setStatus({ code: SpanStatusCode.ERROR, message: detail });
          await deps.audits.fail(record.id, detail);
        }

      },
    );

  const done = (deps.schedule ?? defaultSchedule)(task);
  return {
    ok: true,
    card: card(
      record,
      cachedBlind !== null
        ? "Auditoria iniciada: comparando com a avaliação às cegas já pronta."
        : "Auditoria iniciada: rodando as versões original e às cegas.",
    ),
    done,
  };
}
