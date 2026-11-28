import { SpanStatusCode } from "@opentelemetry/api";

import {
  buildApplicationContextCard,
  restoreApplicationIdentity,
  serializeApplicationContextForLlm,
  type ApplicationContextCard,
} from "./application-card.js";
import {
  buildApplicationListCard,
  restoreQueueLabels,
  serializeJobQueueContextForLlm,
  type ApplicationListCard,
} from "./application-list-card.js";
import { AtsReaderError } from "./ats-reader-error.js";
import type { AtsSelectionReaders } from "./ats-readers.js";
import type { ApplicationDetail } from "./ats-types.js";
import type { AtsEvaluationWriter } from "./ats-evaluation-writer.js";
import { startAudit } from "./audit-application.js";
import type { AuditCard } from "./audit-card.js";
import { confirmInsight } from "./confirm-insight.js";
import { isHelpIntent, JOB_HELP_MESSAGE } from "./help-intent.js";
import type { AuditStore } from "./audits/types.js";
import { evaluateApplication } from "./evaluate-application.js";
import { explainApplication } from "./explain-application.js";
import type { AuditGraph } from "./graph/audit-graph.js";
import type { EvaluationGraph } from "./graph/evaluation-graph.js";
import type { EvaluationInsightCard } from "./insight-card.js";
import { parseConfirmInsightBody } from "./insight-http.js";
import { routeIntent, type IntentClassifier, type IntentDecision } from "./intent-router.js";
import type { InsightRecommendation, InsightStore } from "./insights/types.js";
import { loadJobInsightEnrichment, messageAsksAboutInsights } from "./job-insight-enrichment.js";
import {
  isOverlyBroadRequest,
  requiresApplicationScope,
} from "./job-scope-guard.js";
import { LlmProviderError } from "./llm/llm-provider-error.js";
import type { SimpleLlmResponder } from "./llm/simple-completion.js";
import { COPILOT_ATTR, SpanKind, withSpan } from "./telemetry/spans.js";

/** The suggestion open in the portal, as the recruiter edited it (Confirmar pelo chat). */
export type ChatTurnDraft = {
  insightId: string;
  recommendation: InsightRecommendation;
  responses: Array<{ criterionId: string; score: number; evidence: string }>;
};

export type ChatTurnRequest = {
  jobId: string;
  applicationId?: string;
  delegatedRecruiterId: string;
  message: string;
  draft?: ChatTurnDraft;
  /** The previous turn showed the confirmation card; a short "sim" confirms. */
  awaitingConfirmation?: boolean;
};

/** Result of confirming through the chat; the portal treats it like the button. */
export type ConfirmationCard = {
  kind: "confirmation";
  insightId: string;
  applicationId: string;
  evaluationId: string;
  assistantMessage: null;
};

/**
 * The chat read "save it": nothing is written yet. The card shows what would be
 * saved; the recruiter clicks Gravar (the Confirmar path) or answers "sim".
 */
export type ConfirmQuestionCard = {
  kind: "confirm_question";
  insightId: string;
  applicationId: string;
  assistantMessage: string;
  summary: {
    recommendation: InsightRecommendation;
    responses: Array<{ criterionName: string; score: number }>;
  };
};

/** Answer to a question about the copilot itself: fixed text, no data was read. */
export type HelpCard = {
  kind: "help";
  assistantMessage: string;
};

export type ChatTurnCard =
  | HelpCard
  | ApplicationContextCard
  | ApplicationListCard
  | EvaluationInsightCard
  | AuditCard
  | ConfirmationCard
  | ConfirmQuestionCard;

export type ChatTurnLlmMeta = {
  enabled: boolean;
  warning?: {
    code: string;
    detail: string;
  };
};

export type ChatTurnSuccess = {
  card: ChatTurnCard;
  llm: ChatTurnLlmMeta;
  /** Route of an application-scoped turn and who picked it. */
  route?: IntentDecision;
};

export type ChatTurnFailure = {
  status: number;
  code: string;
  detail: string;
};

export type ChatTurnResult =
  | { ok: true; value: ChatTurnSuccess }
  | { ok: false; error: ChatTurnFailure };

export type HandleChatTurnDeps = {
  readers: AtsSelectionReaders;
  llm: SimpleLlmResponder | null;
  jobApplicationListLimit: number;
  insights?: InsightStore | null;
  graph?: EvaluationGraph | null;
  /** Two-branch audit (ticket 30); runs in background, never writes to the ATS. */
  audits?: AuditStore | null;
  auditGraph?: AuditGraph | null;
  /** Same writer the Confirmar button uses; needed to confirm through the chat. */
  evaluationWriter?: AtsEvaluationWriter | null;
  /** Model fallback when no pattern matches; null keeps routing pattern-only. */
  intentClassifier?: IntentClassifier | null;
  /** Test hook: how the audit background task is scheduled. */
  scheduleAudit?: (task: () => Promise<void>) => Promise<void>;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function parseChatTurnBody(
  body: unknown,
): { ok: true; value: ChatTurnRequest } | { ok: false; error: ChatTurnFailure } {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return {
      ok: false,
      error: {
        status: 400,
        code: "invalid_input",
        detail: "Body must be a JSON object.",
      },
    };
  }

  const record = body as Record<string, unknown>;
  const jobId = record.jobId;
  const applicationIdRaw = record.applicationId;
  const delegatedRecruiterId = record.delegatedRecruiterId;
  const message = record.message;

  if (
    typeof jobId !== "string" ||
    typeof delegatedRecruiterId !== "string" ||
    typeof message !== "string"
  ) {
    return {
      ok: false,
      error: {
        status: 400,
        code: "invalid_input",
        detail: "jobId, delegatedRecruiterId, and message are required strings.",
      },
    };
  }

  let applicationId: string | undefined;
  if (applicationIdRaw !== undefined) {
    if (typeof applicationIdRaw !== "string") {
      return {
        ok: false,
        error: {
          status: 400,
          code: "invalid_input",
          detail: "applicationId must be a string when provided.",
        },
      };
    }
    applicationId = applicationIdRaw;
  }

  if (!isUuid(jobId) || !isUuid(delegatedRecruiterId)) {
    return {
      ok: false,
      error: {
        status: 400,
        code: "invalid_input",
        detail: "jobId and delegatedRecruiterId must be UUIDs.",
      },
    };
  }

  if (applicationId !== undefined && !isUuid(applicationId)) {
    return {
      ok: false,
      error: {
        status: 400,
        code: "invalid_input",
        detail: "applicationId must be a UUID when provided.",
      },
    };
  }

  let draft: ChatTurnDraft | undefined;
  if (record.draft !== undefined) {
    const parsedDraft =
      record.draft !== null && typeof record.draft === "object" && !Array.isArray(record.draft)
        ? parseConfirmInsightBody({ ...(record.draft as Record<string, unknown>), delegatedRecruiterId })
        : null;
    if (parsedDraft === null || !parsedDraft.ok) {
      return {
        ok: false,
        error: {
          status: 400,
          code: "invalid_input",
          detail: `draft: ${parsedDraft === null ? "must be an object." : parsedDraft.error.detail}`,
        },
      };
    }
    draft = {
      insightId: parsedDraft.value.insightId,
      recommendation: parsedDraft.value.recommendation,
      responses: parsedDraft.value.responses,
    };
  }

  if (record.awaitingConfirmation !== undefined && typeof record.awaitingConfirmation !== "boolean") {
    return {
      ok: false,
      error: {
        status: 400,
        code: "invalid_input",
        detail: "awaitingConfirmation must be a boolean when provided.",
      },
    };
  }

  return {
    ok: true,
    value: {
      jobId,
      ...(applicationId !== undefined ? { applicationId } : {}),
      delegatedRecruiterId,
      message,
      ...(draft !== undefined ? { draft } : {}),
      ...(record.awaitingConfirmation === true ? { awaitingConfirmation: true } : {}),
    },
  };
}

function mapAtsReaderError(error: AtsReaderError): ChatTurnFailure {
  const notFoundCodes = new Set([
    "application_not_found",
    "job_not_found",
    "candidate_not_found",
  ]);
  if (notFoundCodes.has(error.code)) {
    return {
      status: 404,
      code: error.code,
      detail: error.message,
    };
  }
  return {
    status: 502,
    code: error.code,
    detail: error.message,
  };
}

async function fillAssistantMessage(
  card: ChatTurnCard,
  request: ChatTurnRequest,
  llm: SimpleLlmResponder,
): Promise<{ card: ChatTurnCard; warning?: ChatTurnLlmMeta["warning"] }> {
  if (request.message.trim().length === 0) {
    return { card };
  }

  if (
    card.kind === "help" ||
    card.kind === "evaluation_insight" ||
    card.kind === "audit" ||
    card.kind === "confirmation" ||
    card.kind === "confirm_question"
  ) {
    return { card };
  }

  const scope = card.kind === "application_context" ? "application" : "job";
  return withSpan(
    "pergunta_livre",
    SpanKind.CHAIN,
    {
      [COPILOT_ATTR.jobId]: request.jobId,
      [COPILOT_ATTR.applicationId]: request.applicationId,
      [COPILOT_ATTR.chatScope]: scope,
    },
    async (span) => {
      const filled = await answerFreeQuestion(card, request, llm);
      span.setAttribute(COPILOT_ATTR.outcome, filled.warning === undefined ? "pronto" : "falha");
      if (filled.warning !== undefined) {
        span.setStatus({ code: SpanStatusCode.ERROR, message: filled.warning.detail });
      }
      return filled;
    },
  );
}

async function answerFreeQuestion(
  card: ApplicationContextCard | ApplicationListCard,
  request: ChatTurnRequest,
  llm: SimpleLlmResponder,
): Promise<{ card: ChatTurnCard; warning?: ChatTurnLlmMeta["warning"] }> {
  try {
    if (card.kind === "application_context") {
      return {
        card: {
          ...card,
          assistantMessage: restoreApplicationIdentity(
            await llm.answer({
              message: request.message,
              applicationContext: serializeApplicationContextForLlm(card),
            }),
            card,
          ),
        },
      };
    }

    return {
      card: {
        ...card,
        assistantMessage: restoreQueueLabels(
          await llm.answerJobQueue({
            message: request.message,
            jobQueueContext: serializeJobQueueContextForLlm(card),
          }),
          card,
        ),
      },
    };
  } catch (error) {
    if (error instanceof LlmProviderError) {
      return {
        card,
        warning: { code: error.code, detail: error.message },
      };
    }
    throw error;
  }
}

async function handleExplainTurn(
  request: ChatTurnRequest & { applicationId: string },
  application: ApplicationDetail,
  deps: HandleChatTurnDeps,
): Promise<ChatTurnResult> {
  if (deps.insights == null) {
    return {
      ok: false,
      error: {
        status: 503,
        code: "insight_store_unavailable",
        detail: "Store de insights não configurado.",
      },
    };
  }

  const explained = await explainApplication(
    {
      jobId: request.jobId,
      applicationId: request.applicationId,
      delegatedRecruiterId: request.delegatedRecruiterId,
      application,
    },
    { insights: deps.insights },
  );

  if (!explained.ok) {
    return { ok: false, error: explained.error };
  }

  return {
    ok: true,
    value: {
      card: explained.card,
      llm: { enabled: false },
    },
  };
}

async function handleAuditTurn(
  request: ChatTurnRequest & { applicationId: string },
  application: Awaited<ReturnType<AtsSelectionReaders["getApplication"]>>,
  deps: HandleChatTurnDeps,
): Promise<ChatTurnResult> {
  const blindRedactionVersion = deps.graph?.ready ? deps.graph.redactionVersion : null;
  if (
    deps.audits == null ||
    deps.insights == null ||
    deps.auditGraph == null ||
    blindRedactionVersion == null
  ) {
    return {
      ok: false,
      error: {
        status: 503,
        code: "audit_unavailable",
        detail: "Audit graph, audit store or blind evaluation is not configured.",
      },
    };
  }

  const started = await startAudit(
    {
      jobId: request.jobId,
      applicationId: request.applicationId,
      delegatedRecruiterId: request.delegatedRecruiterId,
      application,
    },
    {
      audits: deps.audits,
      insights: deps.insights,
      auditGraph: deps.auditGraph,
      blindRedactionVersion,
      blindConfigKey: deps.graph?.ready ? deps.graph.configKey : null,
      ...(deps.scheduleAudit !== undefined ? { schedule: deps.scheduleAudit } : {}),
    },
  );
  if (!started.ok) {
    return { ok: false, error: started.error };
  }
  return { ok: true, value: { card: started.card, llm: { enabled: true } } };
}

async function handleEvaluateTurn(
  request: ChatTurnRequest & { applicationId: string },
  application: Awaited<ReturnType<AtsSelectionReaders["getApplication"]>>,
  deps: HandleChatTurnDeps,
): Promise<ChatTurnResult> {
  if (deps.insights == null || deps.graph == null || !deps.graph.ready) {
    return {
      ok: false,
      error: {
        status: 503,
        code: "evaluation_unavailable",
        detail: "Evaluation graph or insight store is not configured.",
      },
    };
  }

  const evaluated = await evaluateApplication(
    {
      jobId: request.jobId,
      applicationId: request.applicationId,
      delegatedRecruiterId: request.delegatedRecruiterId,
      application,
    },
    { insights: deps.insights, graph: deps.graph },
  );

  if (!evaluated.ok) {
    return { ok: false, error: evaluated.error };
  }

  return {
    ok: true,
    value: {
      card: evaluated.card,
      llm: { enabled: true },
    },
  };
}

/**
 * "Aceito, pode salvar": the same confirmInsight the button calls, on the draft
 * the portal sent. A phrase never writes by itself (askFirst): the turn shows
 * what would be saved; only the "sim" answering that card writes here.
 */
async function handleConfirmTurn(
  request: ChatTurnRequest & { applicationId: string },
  deps: HandleChatTurnDeps,
  askFirst: boolean,
): Promise<ChatTurnResult> {
  if (request.draft === undefined) {
    return {
      ok: false,
      error: {
        status: 409,
        code: "no_open_suggestion",
        detail:
          "Não há sugestão aberta para confirmar. Peça Avaliar e revise o cartão antes de gravar.",
      },
    };
  }
  const insights = deps.insights ?? null;
  const writer = deps.evaluationWriter ?? null;
  if (insights === null || writer === null) {
    return {
      ok: false,
      error: {
        status: 503,
        code: "confirm_unavailable",
        detail: "Confirmar avaliação indisponível neste runtime.",
      },
    };
  }
  const insight = await insights.getById(request.draft.insightId);
  if (insight === null || insight.applicationId !== request.applicationId) {
    return {
      ok: false,
      error: {
        status: 400,
        code: "insight_scope_mismatch",
        detail: "A sugestão aberta não pertence a esta inscrição.",
      },
    };
  }
  if (askFirst) {
    const names = new Map(
      (insight.suggestedEvaluation?.responses ?? []).map((r) => [r.criterionId, r.criterionName]),
    );
    return {
      ok: true,
      value: {
        card: {
          kind: "confirm_question",
          insightId: request.draft.insightId,
          applicationId: request.applicationId,
          assistantMessage:
            "Gravar esta avaliação oficial no ATS, com as notas que estão no cartão?",
          summary: {
            recommendation: request.draft.recommendation,
            responses: request.draft.responses.map((r) => ({
              criterionName: names.get(r.criterionId) ?? r.criterionId,
              score: r.score,
            })),
          },
        },
        llm: { enabled: false },
      },
    };
  }
  const confirmed = await confirmInsight(
    { ...request.draft, delegatedRecruiterId: request.delegatedRecruiterId },
    { insights, readers: deps.readers, writer },
  );
  if (!confirmed.ok) {
    return {
      ok: false,
      error: { status: confirmed.status, code: confirmed.code, detail: confirmed.detail },
    };
  }
  return {
    ok: true,
    value: {
      card: {
        kind: "confirmation",
        insightId: request.draft.insightId,
        applicationId: confirmed.applicationId,
        evaluationId: confirmed.evaluationId,
        assistantMessage: null,
      },
      llm: { enabled: false },
    },
  };
}

async function handleApplicationScopedTurn(
  request: ChatTurnRequest & { applicationId: string },
  deps: HandleChatTurnDeps,
): Promise<ChatTurnResult> {
  let application;
  try {
    application = await deps.readers.getApplication({
      applicationId: request.applicationId,
      delegatedRecruiterId: request.delegatedRecruiterId,
    });
  } catch (error) {
    if (error instanceof AtsReaderError) {
      return { ok: false, error: mapAtsReaderError(error) };
    }
    throw error;
  }

  if (application.jobId !== request.jobId) {
    return {
      ok: false,
      error: {
        status: 400,
        code: "application_scope_mismatch",
        detail: `Application ${request.applicationId} does not belong to job ${request.jobId}.`,
      },
    };
  }

  // Own short trace: the classifier's LLM span nests here when used.
  const route = await withSpan(
    "rotear_intencao",
    SpanKind.CHAIN,
    {
      [COPILOT_ATTR.jobId]: request.jobId,
      [COPILOT_ATTR.applicationId]: request.applicationId,
    },
    async (span) => {
      const decision = await routeIntent(request.message, deps.intentClassifier ?? null, {
        ...(request.awaitingConfirmation === true ? { awaitingConfirmation: true } : {}),
      });
      span.setAttributes({
        [COPILOT_ATTR.intent]: decision.intent,
        [COPILOT_ATTR.intentSource]: decision.source,
      });
      return decision;
    },
  );
  const routed = await runRoutedTurn(route, request, application, deps);
  return routed.ok ? { ok: true, value: { ...routed.value, route } } : routed;
}

async function runRoutedTurn(
  route: IntentDecision,
  request: ChatTurnRequest & { applicationId: string },
  application: ApplicationDetail,
  deps: HandleChatTurnDeps,
): Promise<ChatTurnResult> {
  switch (route.intent) {
    case "confirm":
      return handleConfirmTurn(request, deps, route.source !== "reply");
    case "audit":
      return handleAuditTurn(request, application, deps);
    case "evaluate":
      return handleEvaluateTurn(request, application, deps);
    case "explain":
      return handleExplainTurn(request, application, deps);
    case "free":
      break;
  }

  const llmEnabled = deps.llm !== null;
  let card: ApplicationContextCard = buildApplicationContextCard({
    application,
    jobId: request.jobId,
    applicationId: request.applicationId,
    delegatedRecruiterId: request.delegatedRecruiterId,
  });

  let llmWarning: ChatTurnLlmMeta["warning"];
  if (llmEnabled && deps.llm !== null) {
    const filled = await fillAssistantMessage(card, request, deps.llm);
    card = filled.card as ApplicationContextCard;
    llmWarning = filled.warning;
  }

  return {
    ok: true,
    value: {
      card,
      llm: {
        enabled: llmEnabled,
        ...(llmWarning !== undefined ? { warning: llmWarning } : {}),
      },
    },
  };
}

async function handleJobScopedTurn(
  request: ChatTurnRequest,
  deps: HandleChatTurnDeps,
): Promise<ChatTurnResult> {
  if (isHelpIntent(request.message)) {
    return {
      ok: true,
      value: { card: { kind: "help", assistantMessage: JOB_HELP_MESSAGE }, llm: { enabled: false } },
    };
  }

  if (requiresApplicationScope(request.message)) {
    return {
      ok: false,
      error: {
        status: 400,
        code: "application_scope_required",
        detail:
          "This question requires a selected application. Select a row in the list or include applicationId.",
      },
    };
  }

  let job;
  try {
    job = await deps.readers.getJob({
      jobId: request.jobId,
      delegatedRecruiterId: request.delegatedRecruiterId,
    });
  } catch (error) {
    if (error instanceof AtsReaderError) {
      return { ok: false, error: mapAtsReaderError(error) };
    }
    throw error;
  }

  let page;
  try {
    page = await deps.readers.listApplications({
      jobId: request.jobId,
      delegatedRecruiterId: request.delegatedRecruiterId,
      limit: deps.jobApplicationListLimit,
    });
  } catch (error) {
    if (error instanceof AtsReaderError) {
      return { ok: false, error: mapAtsReaderError(error) };
    }
    throw error;
  }

  const insightByApplicationId = await loadJobInsightEnrichment(
    deps.insights,
    request.jobId,
    job.version,
    page.data.map((application) => ({
      id: application.id,
      currentStageId: application.currentStageId,
    })),
    { includeRationales: messageAsksAboutInsights(request.message) },
  );

  const llmEnabled = deps.llm !== null;
  let card: ApplicationListCard = buildApplicationListCard({
    job,
    applications: page.data,
    delegatedRecruiterId: request.delegatedRecruiterId,
    limit: deps.jobApplicationListLimit,
    hasMore: page.hasMore,
    insightByApplicationId,
  });

  let llmWarning: ChatTurnLlmMeta["warning"];
  if (llmEnabled && deps.llm !== null) {
    const filled = await fillAssistantMessage(card, request, deps.llm);
    card = filled.card as ApplicationListCard;
    llmWarning = filled.warning;
  }

  return {
    ok: true,
    value: {
      card,
      llm: {
        enabled: llmEnabled,
        ...(llmWarning !== undefined ? { warning: llmWarning } : {}),
      },
    },
  };
}

export async function handleChatTurn(
  request: ChatTurnRequest,
  deps: HandleChatTurnDeps,
): Promise<ChatTurnResult> {
  if (isOverlyBroadRequest(request.message)) {
    return {
      ok: false,
      error: {
        status: 400,
        code: "scope_too_broad",
        detail:
          "Pedido amplo demais para esta vaga. Filtre pela fila (metadados/insights) ou selecione uma inscrição para análise unitária.",
      },
    };
  }

  if (request.applicationId !== undefined) {
    return handleApplicationScopedTurn(
      { ...request, applicationId: request.applicationId },
      deps,
    );
  }
  return handleJobScopedTurn(request, deps);
}
