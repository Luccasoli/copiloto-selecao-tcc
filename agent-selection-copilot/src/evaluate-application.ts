import { type Span, SpanStatusCode } from "@opentelemetry/api";

import type { ApplicationDetail } from "./ats-types.js";
import { criteriaForStage, isScreeningStage, STAGE_NOT_SCREENING_ERROR } from "./ats-types.js";
import type { EvaluationGraph } from "./graph/evaluation-graph.js";
import type { EvaluationGraphRunInput } from "./graph/types.js";
import {
  buildEvaluationInsightCard,
  type EvaluationInsightCard,
} from "./insight-card.js";
import type { InsightStore } from "./insights/types.js";
import { LlmProviderError } from "./llm/llm-provider-error.js";
import { COPILOT_ATTR, SpanKind, withSpan } from "./telemetry/spans.js";

export type EvaluateApplicationFailure = {
  status: number;
  code: string;
  detail: string;
};

export type EvaluateApplicationResult =
  | { ok: true; card: EvaluationInsightCard }
  | { ok: false; error: EvaluateApplicationFailure };

export type EvaluateApplicationDeps = {
  insights: InsightStore;
  graph: EvaluationGraph;
};

export type EvaluateApplicationInput = {
  jobId: string;
  applicationId: string;
  delegatedRecruiterId: string;
  application: ApplicationDetail;
};

function screeningAnswerText(
  answer: ApplicationDetail["screeningAnswers"][number],
): string {
  if ("text" in answer && typeof answer.text === "string") {
    return answer.text;
  }
  if ("optionLabel" in answer && typeof answer.optionLabel === "string") {
    return answer.optionLabel;
  }
  return "";
}

/** Same graph input for Avaliar and for both audit branches (ticket 30). */
export function graphRunInputFor(
  application: ApplicationDetail,
  criteria: ReturnType<typeof criteriaForStage>,
): EvaluationGraphRunInput {
  return {
    criteria: criteria.map((criterion) => ({
      id: criterion.id,
      name: criterion.name,
      description: criterion.description,
    })),
    resumeSnapshot: application.resumeSnapshot,
    screeningAnswers: application.screeningAnswers.map((answer) => ({
      prompt: answer.prompt,
      answer: screeningAnswerText(answer),
    })),
    jobTitle: application.job.title,
    // Read only by the `redact` node; the LLM roles never see it.
    candidate: {
      name: application.candidate.name,
      email: application.candidate.email,
    },
  };
}

export function resolveStageName(application: ApplicationDetail): string {
  const stage = application.job.hiringProcess.stages.find(
    (item) => item.id === application.currentStageId,
  );
  return stage?.name ?? application.currentStageId;
}

function toInsightCard(
  input: EvaluateApplicationInput,
  insight: Parameters<typeof buildEvaluationInsightCard>[0]["insight"],
  assistantMessage: string,
): EvaluationInsightCard {
  const stageId = input.application.currentStageId;
  return buildEvaluationInsightCard({
    insight,
    jobId: input.jobId,
    applicationId: input.applicationId,
    delegatedRecruiterId: input.delegatedRecruiterId,
    candidate: {
      id: input.application.candidate.id,
      name: input.application.candidate.name,
    },
    stage: { id: stageId, name: resolveStageName(input.application) },
    assistantMessage,
  });
}

export function failureDetail(error: unknown): string {
  if (error instanceof LlmProviderError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Evaluation graph failed";
}

/** Correlation ids of one request (ticket 33): never names, e-mails or the recruiter. */
export function requestSpanAttributes(input: {
  jobId: string;
  applicationId: string;
  application: ApplicationDetail;
}) {
  return {
    [COPILOT_ATTR.applicationId]: input.applicationId,
    [COPILOT_ATTR.jobId]: input.jobId,
    [COPILOT_ATTR.stageId]: input.application.currentStageId,
    [COPILOT_ATTR.criteriaVersion]: input.application.job.version,
  };
}

/**
 * On-demand Avaliar: invalidate other stages, reuse pronto, or run LangGraph
 * and persist analisando → pronto|falha (never writes to ATS). One trace per
 * request (ticket 33).
 */
export function evaluateApplication(
  input: EvaluateApplicationInput,
  deps: EvaluateApplicationDeps,
): Promise<EvaluateApplicationResult> {
  return withSpan(
    "avaliar",
    SpanKind.AGENT,
    {
      ...requestSpanAttributes(input),
      [COPILOT_ATTR.redactionVersion]: deps.graph.redactionVersion,
      [COPILOT_ATTR.configKey]: deps.graph.configKey,
    },
    async (span) => {
      const result = await evaluateInSpan(input, deps, span);
      if (!result.ok) {
        span.setAttribute(COPILOT_ATTR.outcome, result.error.code);
      }
      return result;
    },
  );
}

async function evaluateInSpan(
  input: EvaluateApplicationInput,
  deps: EvaluateApplicationDeps,
  span: Span,
): Promise<EvaluateApplicationResult> {
  if (!deps.graph.ready) {
    return {
      ok: false,
      error: {
        status: 503,
        code: "evaluation_unavailable",
        detail: "Evaluation graph or insight store is not configured.",
      },
    };
  }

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

  await deps.insights.invalidateForApplication(input.applicationId, stageId);

  const runInput = graphRunInputFor(input.application, criteria);
  const inputsHash = deps.graph.inputsHash(runInput);

  const existing = await deps.insights.get({
    applicationId: input.applicationId,
    stageId,
    criteriaVersion,
  });

  if (
    existing?.status === "pronto" &&
    existing.suggestedEvaluation !== null &&
    // Never reuse a suggestion produced under another redaction (ticket 29),
    // another model, sampling or prompt set (ticket 30), or another graph
    // version or input text (ticket 35).
    existing.redactionVersion === deps.graph.redactionVersion &&
    existing.configKey === deps.graph.configKey &&
    existing.inputsHash === inputsHash
  ) {
    span.setAttributes({
      [COPILOT_ATTR.insightId]: existing.id,
      [COPILOT_ATTR.reused]: true,
      [COPILOT_ATTR.outcome]: "reused",
    });
    return {
      ok: true,
      card: toInsightCard(
        input,
        existing,
        "Reutilizando insight pronto para esta etapa.",
      ),
    };
  }

  const pending = await deps.insights.upsert({
    jobId: input.jobId,
    applicationId: input.applicationId,
    stageId,
    criteriaVersion,
    status: "analisando",
    suggestedEvaluation: null,
    cost: null,
    errorDetail: null,
    redactionVersion: deps.graph.redactionVersion,
    configKey: deps.graph.configKey,
    inputsHash,
  });
  span.setAttributes({ [COPILOT_ATTR.insightId]: pending.id, [COPILOT_ATTR.reused]: false });

  try {
    const graphResult = await deps.graph.run(runInput);

    const ready = await deps.insights.upsert({
      jobId: input.jobId,
      applicationId: input.applicationId,
      stageId,
      criteriaVersion,
      status: "pronto",
      suggestedEvaluation: graphResult.suggestedEvaluation,
      cost: graphResult.cost,
      errorDetail: null,
      redactionVersion: deps.graph.redactionVersion,
      configKey: deps.graph.configKey,
      inputsHash,
    });

    span.setAttribute(COPILOT_ATTR.outcome, "pronto");
    return {
      ok: true,
      card: toInsightCard(
        input,
        ready,
        "Avaliação sugerida pronta (ainda não gravada no ATS).",
      ),
    };
  } catch (error) {
    const detail = failureDetail(error);
    span.setAttribute(COPILOT_ATTR.outcome, "falha");
    span.setStatus({ code: SpanStatusCode.ERROR, message: detail });
    const failed = await deps.insights.upsert({
      jobId: input.jobId,
      applicationId: input.applicationId,
      stageId,
      criteriaVersion,
      status: "falha",
      suggestedEvaluation: null,
      cost: null,
      errorDetail: detail,
    });

    return {
      ok: true,
      card: toInsightCard(
        input,
        failed,
        "Não foi possível concluir a avaliação. Você pode tentar de novo.",
      ),
    };
  }
}
