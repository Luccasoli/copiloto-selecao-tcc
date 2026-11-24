import Fastify, { type FastifyInstance } from "fastify";

import type { AtsSelectionReaders } from "./ats-readers.js";
import type { AtsEvaluationWriter } from "./ats-evaluation-writer.js";
import { toAuditView } from "./audit-card.js";
import type { AuditStore } from "./audits/types.js";
import { handleChatTurn, parseChatTurnBody } from "./chat-turn.js";
import { confirmInsight } from "./confirm-insight.js";
import { discardInsight } from "./discard-insight.js";
import type { AuditGraph } from "./graph/audit-graph.js";
import type { EvaluationGraph } from "./graph/evaluation-graph.js";
import {
  parseConfirmInsightBody,
  parseDiscardInsightBody,
} from "./insight-http.js";
import type { InsightStore } from "./insights/types.js";
import type { IntentClassifier } from "./intent-router.js";
import type { SimpleLlmResponder } from "./llm/simple-completion.js";
import { DEFAULT_JOB_APPLICATION_LIST_LIMIT } from "./config.js";

export type SelectionHttpAppDeps = {
  readers: AtsSelectionReaders;
  probeDelegatedRecruiterId: string;
  probeJobId: string;
  debugProbeEnabled?: boolean;
  llm?: SimpleLlmResponder | null;
  /** Fallback router when no fixed pattern matches (FOCO item 3). */
  intentClassifier?: IntentClassifier | null;
  jobApplicationListLimit?: number;
  insights?: InsightStore | null;
  graph?: EvaluationGraph | null;
  /** MCP write path for Confirmar (outside LangGraph). */
  evaluationWriter?: AtsEvaluationWriter | null;
  /** Two-branch audit (ticket 30); no writer is passed to it. */
  audits?: AuditStore | null;
  auditGraph?: AuditGraph | null;
  scheduleAudit?: (task: () => Promise<void>) => Promise<void>;
};

export function createSelectionHttpApp(deps: SelectionHttpAppDeps): FastifyInstance {
  const app = Fastify({ logger: false });

  app.get("/health/ready", async () => ({ status: "ready" }));

  app.post("/v1/chat/turn", async (request, reply) => {
    const parsed = parseChatTurnBody(request.body);
    if (!parsed.ok) {
      return reply.status(parsed.error.status).send({
        code: parsed.error.code,
        detail: parsed.error.detail,
      });
    }

    const result = await handleChatTurn(parsed.value, {
      readers: deps.readers,
      llm: deps.llm ?? null,
      jobApplicationListLimit:
        deps.jobApplicationListLimit ?? DEFAULT_JOB_APPLICATION_LIST_LIMIT,
      insights: deps.insights ?? null,
      graph: deps.graph ?? null,
      audits: deps.audits ?? null,
      auditGraph: deps.auditGraph ?? null,
      evaluationWriter: deps.evaluationWriter ?? null,
      intentClassifier: deps.intentClassifier ?? null,
      ...(deps.scheduleAudit !== undefined ? { scheduleAudit: deps.scheduleAudit } : {}),
    });
    if (!result.ok) {
      return reply.status(result.error.status).send({
        code: result.error.code,
        detail: result.error.detail,
      });
    }
    return result.value;
  });

  app.get<{ Params: { auditId: string } }>("/v1/audits/:auditId", async (request, reply) => {
    if (deps.audits == null) {
      return reply.status(503).send({ code: "audit_unavailable", detail: "Audit store is not configured." });
    }
    const record = await deps.audits.get(request.params.auditId).catch(() => null);
    if (record === null) {
      return reply.status(404).send({ code: "audit_not_found", detail: "Audit not found." });
    }
    return { audit: toAuditView(record) };
  });

  app.post("/v1/insights/confirm", async (request, reply) => {
    const insights = deps.insights ?? null;
    const writer = deps.evaluationWriter ?? null;
    if (insights === null || writer === null) {
      return reply.status(503).send({
        code: "confirm_unavailable",
        detail: "Confirmar avaliação indisponível neste runtime.",
      });
    }

    const parsed = parseConfirmInsightBody(request.body);
    if (!parsed.ok) {
      return reply.status(parsed.error.status).send({
        code: parsed.error.code,
        detail: parsed.error.detail,
      });
    }

    const result = await confirmInsight(parsed.value, {
      insights,
      readers: deps.readers,
      writer,
    });
    if (!result.ok) {
      return reply.status(result.status).send({
        code: result.code,
        detail: result.detail,
      });
    }
    return {
      applicationId: result.applicationId,
      evaluationId: result.evaluationId,
    };
  });

  app.post("/v1/insights/discard", async (request, reply) => {
    const insights = deps.insights ?? null;
    if (insights === null) {
      return reply.status(503).send({
        code: "discard_unavailable",
        detail: "Descartar insight indisponível neste runtime.",
      });
    }

    const parsed = parseDiscardInsightBody(request.body);
    if (!parsed.ok) {
      return reply.status(parsed.error.status).send({
        code: parsed.error.code,
        detail: parsed.error.detail,
      });
    }

    const result = await discardInsight(
      {
        insightId: parsed.value.insightId,
        delegatedRecruiterId: parsed.value.delegatedRecruiterId,
      },
      { insights, readers: deps.readers },
    );
    if (!result.ok) {
      return reply.status(result.status).send({
        code: result.code,
        detail: result.detail,
      });
    }
    return {
      applicationId: result.applicationId,
      discarded: true,
    };
  });

  if (deps.debugProbeEnabled ?? false) {
    /** Dev/smoke: proves automation Bearer + MCP listApplications read path. */
    app.get("/v1/probe/mcp", async (_request, reply) => {
      try {
        const tools = await deps.readers.listTools(deps.probeDelegatedRecruiterId);
        const applications = await deps.readers.listApplications({
          jobId: deps.probeJobId,
          delegatedRecruiterId: deps.probeDelegatedRecruiterId,
        });
        return {
          tools,
          listApplications: {
            jobId: deps.probeJobId,
            count: applications.data.length,
          },
        };
      } catch (error) {
        const detail =
          error instanceof Error ? error.message : "MCP probe failed";
        return reply.status(503).send({
          status: "unavailable",
          detail,
        });
      }
    });
  }

  return app;
}
