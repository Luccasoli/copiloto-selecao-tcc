/**
 * Browser: Vite proxies `/selection-copilot` → selection-copilot:3002.
 * Scripts/Node: `VITE_SELECTION_COPILOT_BASE_URL` or `SELECTION_COPILOT_BASE_URL`
 * (default Compose DNS http://selection-copilot:3002).
 */
export function selectionCopilotBaseUrl(): string {
  if (typeof window !== "undefined") {
    return "/selection-copilot";
  }
  return (
    process.env.VITE_SELECTION_COPILOT_BASE_URL ??
    process.env.SELECTION_COPILOT_BASE_URL ??
    "http://selection-copilot:3002"
  );
}

export type ApplicationContextCard = {
  kind: "application_context";
  scope: {
    jobId: string;
    applicationId: string;
    delegatedRecruiterId: string;
  };
  job: {
    id: string;
    title: string;
  };
  candidate: {
    id: string;
    name: string;
    email: string;
  };
  stage: {
    id: string;
    name: string;
  } | null;
  application: {
    status: string;
    version: number;
  };
  screening: {
    answers: Array<{
      questionId: string;
      prompt: string;
      answer: string;
    }>;
  };
  resume: {
    snapshot: string;
  };
  assistantMessage: string | null;
};

export type ApplicationListCard = {
  kind: "application_list";
  scope: {
    jobId: string;
    delegatedRecruiterId: string;
  };
  job: {
    id: string;
    title: string;
  };
  list: {
    caption: string;
    shown: number;
    limit: number;
    hasMore: boolean;
    rows: Array<{
      applicationId: string;
      candidateName: string;
      candidateEmail: string;
      status: string;
      stageName: string;
      insight: string | null;
      /** Present when insight is pronto; used by copiloto NL, not by the table UI. */
      insightRationale?: string | null;
    }>;
  };
  assistantMessage: string | null;
};

/** Answer to a question about the copilot itself: fixed text, no data was read. */
export type HelpCard = {
  kind: "help";
  assistantMessage: string;
};

export type EvaluationInsightCard = {
  kind: "evaluation_insight";
  scope: {
    jobId: string;
    applicationId: string;
    delegatedRecruiterId: string;
  };
  candidate: {
    id: string;
    name: string;
  };
  stage: {
    id: string;
    name: string;
  };
  insight: {
    id: string;
    status:
      "analisando" | "pronto" | "falha" | "reprovado_na_triagem" | "confirmando" | "confirmado";
    criteriaVersion: number;
    /** Non-null when the model read only redacted text (avaliação às cegas). */
    redactionVersion?: string | null;
    suggestedEvaluation: {
      recommendation: "strong_no" | "no" | "yes" | "strong_yes";
      /** Present on new analyses; older cached insights may omit it. */
      recommendationRationale?: string;
      responses: Array<{
        criterionId: string;
        criterionName: string;
        score: number;
        evidence: string;
        supportedByText: boolean;
        /** Evidence located in the original text; null when not found. */
        originalEvidence?: string | null;
      }>;
      alerts: Array<{
        code: string;
        message: string;
        criterionId?: string;
      }>;
    } | null;
    cost: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    } | null;
    errorDetail: string | null;
  };
  assistantMessage: string | null;
};

/** Sensitivity audit (ticket 30): original × blind comparison, never written to the ATS. */
export type AuditComparisonView = {
  threshold: number;
  criteria: Array<{
    criterionId: string;
    criterionName: string;
    originalScore: number;
    blindScore: number;
    delta: number;
    divergent: boolean;
  }>;
  recommendation: {
    original: "strong_no" | "no" | "yes" | "strong_yes";
    blind: "strong_no" | "no" | "yes" | "strong_yes";
    changed: boolean;
  };
  maxAbsDelta: number;
  divergentCount: number;
  alerts: Array<{ code: string; message: string; criterionId?: string }>;
};

type TokenCost = { promptTokens: number; completionTokens: number; totalTokens: number };

export type AuditView = {
  id: string;
  status: "auditando" | "pronto" | "falha";
  criteriaVersion: number;
  redactionVersion: string;
  blindReused: boolean | null;
  comparison: AuditComparisonView | null;
  cost: { original: TokenCost; blind: TokenCost; incurred: TokenCost } | null;
  latencyMs: number | null;
  createdAt: string;
  finishedAt: string | null;
  failureMessage: string | null;
};

export type AuditCard = {
  kind: "audit";
  scope: {
    jobId: string;
    applicationId: string;
    delegatedRecruiterId: string;
  };
  candidate: { id: string; name: string };
  stage: { id: string; name: string };
  audit: AuditView;
  assistantMessage: string | null;
};

export type SelectionChatCard =
  ApplicationContextCard | ApplicationListCard | EvaluationInsightCard | AuditCard;

export type SelectionChatTurnLlmMeta = {
  enabled: boolean;
  warning?: {
    code: string;
    detail: string;
  };
};

/** Result of "aceito, pode salvar" in the chat: the same outcome as the Confirmar button. */
export type ConfirmationCard = {
  kind: "confirmation";
  insightId: string;
  applicationId: string;
  evaluationId: string;
  assistantMessage: null;
};

/** The chat read "save it": shows what would be saved; nothing is written yet. */
export type ConfirmQuestionCard = {
  kind: "confirm_question";
  insightId: string;
  applicationId: string;
  assistantMessage: string;
  summary: {
    recommendation: SelectionChatTurnDraft["recommendation"];
    responses: Array<{ criterionName: string; score: number }>;
  };
};

export type SelectionChatTurnSuccess = {
  card: SelectionChatCard | ConfirmationCard | ConfirmQuestionCard | HelpCard;
  llm: SelectionChatTurnLlmMeta;
};

export type SelectionChatTurnError = {
  code: string;
  detail: string;
};

export type SelectionChatTurnOk = {
  ok: true;
  data: SelectionChatTurnSuccess;
  status: number;
};

export type SelectionChatTurnErr = {
  ok: false;
  error: SelectionChatTurnError;
  status: number;
};

export type SelectionChatTurnResult = SelectionChatTurnOk | SelectionChatTurnErr;

/** The suggestion open on screen, as edited, sent with every application-scoped turn. */
export type SelectionChatTurnDraft = {
  insightId: string;
  recommendation: "strong_no" | "no" | "yes" | "strong_yes";
  responses: Array<{ criterionId: string; score: number; evidence: string }>;
};

export type SelectionChatTurnInput = {
  jobId: string;
  applicationId?: string;
  delegatedRecruiterId: string;
  message: string;
  draft?: SelectionChatTurnDraft;
  /** The previous turn asked for a "sim" on this application. */
  awaitingConfirmation?: boolean;
};

export type ConfirmInsightInput = {
  insightId: string;
  delegatedRecruiterId: string;
  recommendation: NonNullable<
    EvaluationInsightCard["insight"]["suggestedEvaluation"]
  >["recommendation"];
  responses: Array<{
    criterionId: string;
    score: number;
    evidence: string;
  }>;
  supersedesEvaluationId?: string;
};

export type ConfirmInsightSuccess = {
  applicationId: string;
  evaluationId: string;
};

export type DiscardInsightInput = {
  insightId: string;
  delegatedRecruiterId: string;
};

export type DiscardInsightSuccess = {
  applicationId: string;
  discarded: true;
};

export type SelectionInsightActionOk<T> = {
  ok: true;
  data: T;
  status: number;
};

export type SelectionInsightActionErr = {
  ok: false;
  error: SelectionChatTurnError;
  status: number;
};

export type ConfirmInsightResult =
  SelectionInsightActionOk<ConfirmInsightSuccess> | SelectionInsightActionErr;

export type DiscardInsightResult =
  SelectionInsightActionOk<DiscardInsightSuccess> | SelectionInsightActionErr;

export const JOB_QUEUE_CHIP_MESSAGE = "Inscritos desta vaga";
export const EVALUATE_CHIP_MESSAGE = "Avaliar esta pessoa";
export const EXPLAIN_CHIP_MESSAGE = "Por que esta sugestão?";
export const AUDIT_CHIP_MESSAGE = "Auditar sensibilidade deste perfil";

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

async function parseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function parseSelectionError(status: number, parsed: unknown): SelectionChatTurnError {
  if (
    parsed !== null &&
    typeof parsed === "object" &&
    "code" in parsed &&
    "detail" in parsed &&
    typeof (parsed as SelectionChatTurnError).code === "string" &&
    typeof (parsed as SelectionChatTurnError).detail === "string"
  ) {
    return parsed as SelectionChatTurnError;
  }
  return {
    code: "http_error",
    detail:
      typeof parsed === "string"
        ? parsed
        : status >= 500
          ? "Erro no servidor do copiloto de seleção"
          : "Falha ao contactar o copiloto de seleção",
  };
}

const SELECTION_TURN_ERROR_MESSAGES: Record<string, string> = {
  application_scope_mismatch: "Esta inscrição não pertence a este Job.",
  application_scope_required:
    "Selecione uma inscrição na lista para perguntas sobre currículo, triagem ou avaliação individual.",
  application_not_found: "Inscrição não encontrada.",
  job_not_found: "Job não encontrado.",
  candidate_not_found: "Candidato não encontrado.",
  invalid_input: "Mensagem ou escopo inválido.",
  no_open_suggestion:
    "Não há sugestão aberta para confirmar. Peça Avaliar e revise o cartão antes de gravar.",
  insight_scope_mismatch: "A sugestão aberta não pertence a esta inscrição.",
  invalid_response: "Resposta inválida do copiloto de seleção.",
  evaluation_unavailable: "Avaliação assistida indisponível no momento.",
  audit_unavailable: "Auditoria indisponível no momento.",
  stage_criteria_missing: "Esta etapa não tem critérios de avaliação.",
  stage_not_screening: "O copiloto avalia só inscrições na Triagem.",
  insight_not_found: "Sugestão não encontrada ou já encerrada.",
  insight_not_ready: "Só é possível confirmar uma sugestão pronta.",
  explain_insight_not_ready: "Não há sugestão pronta para explicar. Use Avaliar primeiro.",
  scope_too_broad:
    "Pedido amplo demais. Pergunte sobre as inscrições desta vaga ou selecione uma pessoa.",
  insight_confirm_in_progress: "Confirmação já em andamento para esta sugestão.",
  application_not_active: "A inscrição precisa estar ativa para gravar a avaliação.",
  confirm_unavailable: "Confirmar avaliação indisponível no momento.",
  discard_unavailable: "Descartar insight indisponível no momento.",
  discard_forbidden: "Sem permissão para descartar o insight desta inscrição.",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function parseApplicationContextCard(card: Record<string, unknown>): ApplicationContextCard | null {
  if (card.kind !== "application_context") return null;
  if (!isRecord(card.candidate) || typeof card.candidate.name !== "string") return null;
  if (!isRecord(card.job) || typeof card.job.title !== "string") return null;
  if (!isRecord(card.application) || typeof card.application.status !== "string") return null;
  if (!isRecord(card.screening) || !Array.isArray(card.screening.answers)) return null;
  if (!isRecord(card.resume) || typeof card.resume.snapshot !== "string") return null;
  return card as ApplicationContextCard;
}

function parseApplicationListCard(card: Record<string, unknown>): ApplicationListCard | null {
  if (card.kind !== "application_list") return null;
  if (!isRecord(card.job) || typeof card.job.title !== "string") return null;
  if (!isRecord(card.list) || !Array.isArray(card.list.rows)) return null;
  if (typeof card.list.caption !== "string") return null;
  return card as ApplicationListCard;
}

function parseEvaluationInsightCard(card: Record<string, unknown>): EvaluationInsightCard | null {
  if (card.kind !== "evaluation_insight") return null;
  if (!isRecord(card.candidate) || typeof card.candidate.name !== "string") return null;
  if (!isRecord(card.stage) || typeof card.stage.name !== "string") return null;
  if (!isRecord(card.insight) || typeof card.insight.status !== "string") return null;
  return card as EvaluationInsightCard;
}

function parseAuditView(audit: unknown): AuditView | null {
  if (!isRecord(audit) || typeof audit.id !== "string" || typeof audit.status !== "string") {
    return null;
  }
  return audit as AuditView;
}

function parseAuditCard(card: Record<string, unknown>): AuditCard | null {
  if (card.kind !== "audit") return null;
  if (!isRecord(card.candidate) || typeof card.candidate.name !== "string") return null;
  if (!isRecord(card.stage) || typeof card.stage.name !== "string") return null;
  if (parseAuditView(card.audit) === null) return null;
  return card as AuditCard;
}

function parseSelectionChatTurnSuccess(parsed: unknown): SelectionChatTurnSuccess | null {
  if (!isRecord(parsed)) return null;
  const card = parsed.card;
  const llm = parsed.llm;
  if (!isRecord(card)) return null;
  if (!isRecord(llm) || typeof llm.enabled !== "boolean") return null;

  const applicationCard = parseApplicationContextCard(card);
  if (applicationCard !== null) {
    return { card: applicationCard, llm: llm as SelectionChatTurnLlmMeta };
  }

  const listCard = parseApplicationListCard(card);
  if (listCard !== null) {
    return { card: listCard, llm: llm as SelectionChatTurnLlmMeta };
  }

  const insightCard = parseEvaluationInsightCard(card);
  if (insightCard !== null) {
    return { card: insightCard, llm: llm as SelectionChatTurnLlmMeta };
  }

  const auditCard = parseAuditCard(card);
  if (auditCard !== null) {
    return { card: auditCard, llm: llm as SelectionChatTurnLlmMeta };
  }

  if (card.kind === "help" && typeof card.assistantMessage === "string") {
    return {
      card: { kind: "help", assistantMessage: card.assistantMessage },
      llm: llm as SelectionChatTurnLlmMeta,
    };
  }

  if (
    card.kind === "confirmation" &&
    typeof card.insightId === "string" &&
    typeof card.applicationId === "string" &&
    typeof card.evaluationId === "string"
  ) {
    return {
      card: {
        kind: "confirmation",
        insightId: card.insightId,
        applicationId: card.applicationId,
        evaluationId: card.evaluationId,
        assistantMessage: null,
      },
      llm: llm as SelectionChatTurnLlmMeta,
    };
  }

  if (
    card.kind === "confirm_question" &&
    typeof card.insightId === "string" &&
    typeof card.applicationId === "string" &&
    typeof card.assistantMessage === "string" &&
    isRecord(card.summary) &&
    typeof card.summary.recommendation === "string" &&
    Array.isArray(card.summary.responses)
  ) {
    return {
      card: {
        kind: "confirm_question",
        insightId: card.insightId,
        applicationId: card.applicationId,
        assistantMessage: card.assistantMessage,
        summary: card.summary as ConfirmQuestionCard["summary"],
      },
      llm: llm as SelectionChatTurnLlmMeta,
    };
  }

  return null;
}

/** Recruiter-facing copy for selection chat turn failures (PT-BR). */
export function formatSelectionTurnError(error: SelectionChatTurnError): string {
  const mapped = SELECTION_TURN_ERROR_MESSAGES[error.code];
  if (mapped !== undefined) return mapped;
  return error.detail || "Falha ao contactar o copiloto de seleção.";
}

export async function selectionChatTurn(
  input: SelectionChatTurnInput,
  fetchImpl?: FetchLike,
): Promise<SelectionChatTurnResult> {
  const fetchLike = fetchImpl ?? fetch;
  const body: Record<string, unknown> = {
    jobId: input.jobId,
    delegatedRecruiterId: input.delegatedRecruiterId,
    message: input.message,
  };
  if (input.applicationId !== undefined) {
    body.applicationId = input.applicationId;
  }
  if (input.draft !== undefined) {
    body.draft = input.draft;
  }
  if (input.awaitingConfirmation === true) {
    body.awaitingConfirmation = true;
  }

  const response = await fetchLike(`${selectionCopilotBaseUrl()}/v1/chat/turn`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const parsed = await parseBody(response);
  if (response.ok) {
    const data = parseSelectionChatTurnSuccess(parsed);
    if (!data) {
      return {
        ok: false,
        error: {
          code: "invalid_response",
          detail: "Resposta inválida do copiloto de seleção",
        },
        status: 502,
      };
    }
    return {
      ok: true,
      data,
      status: response.status,
    };
  }

  return {
    ok: false,
    error: parseSelectionError(response.status, parsed),
    status: response.status,
  };
}

function parseConfirmSuccess(parsed: unknown): ConfirmInsightSuccess | null {
  if (!isRecord(parsed)) return null;
  if (typeof parsed.applicationId !== "string" || typeof parsed.evaluationId !== "string") {
    return null;
  }
  return {
    applicationId: parsed.applicationId,
    evaluationId: parsed.evaluationId,
  };
}

function parseDiscardSuccess(parsed: unknown): DiscardInsightSuccess | null {
  if (!isRecord(parsed)) return null;
  if (typeof parsed.applicationId !== "string" || parsed.discarded !== true) {
    return null;
  }
  return {
    applicationId: parsed.applicationId,
    discarded: true,
  };
}

export async function confirmSelectionInsight(
  input: ConfirmInsightInput,
  fetchImpl?: FetchLike,
): Promise<ConfirmInsightResult> {
  const fetchLike = fetchImpl ?? fetch;
  const body: Record<string, unknown> = {
    insightId: input.insightId,
    delegatedRecruiterId: input.delegatedRecruiterId,
    recommendation: input.recommendation,
    responses: input.responses,
  };
  if (input.supersedesEvaluationId !== undefined) {
    body.supersedesEvaluationId = input.supersedesEvaluationId;
  }

  const response = await fetchLike(`${selectionCopilotBaseUrl()}/v1/insights/confirm`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const parsed = await parseBody(response);
  if (response.ok) {
    const data = parseConfirmSuccess(parsed);
    if (!data) {
      return {
        ok: false,
        error: {
          code: "invalid_response",
          detail: "Resposta inválida do copiloto de seleção",
        },
        status: 502,
      };
    }
    return { ok: true, data, status: response.status };
  }

  return {
    ok: false,
    error: parseSelectionError(response.status, parsed),
    status: response.status,
  };
}

export async function discardSelectionInsight(
  input: DiscardInsightInput,
  fetchImpl?: FetchLike,
): Promise<DiscardInsightResult> {
  const fetchLike = fetchImpl ?? fetch;
  const response = await fetchLike(`${selectionCopilotBaseUrl()}/v1/insights/discard`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      insightId: input.insightId,
      delegatedRecruiterId: input.delegatedRecruiterId,
    }),
  });

  const parsed = await parseBody(response);
  if (response.ok) {
    const data = parseDiscardSuccess(parsed);
    if (!data) {
      return {
        ok: false,
        error: {
          code: "invalid_response",
          detail: "Resposta inválida do copiloto de seleção",
        },
        status: 502,
      };
    }
    return { ok: true, data, status: response.status };
  }

  return {
    ok: false,
    error: parseSelectionError(response.status, parsed),
    status: response.status,
  };
}

/** Polls one audit (ticket 30). Returns null when it no longer exists. */
export async function fetchSelectionAudit(
  auditId: string,
  fetchImpl?: FetchLike,
): Promise<AuditView | null> {
  const fetchLike = fetchImpl ?? fetch;
  const response = await fetchLike(
    `${selectionCopilotBaseUrl()}/v1/audits/${encodeURIComponent(auditId)}`,
    { method: "GET", headers: { Accept: "application/json" } },
  );
  if (!response.ok) return null;
  const parsed = await parseBody(response);
  return isRecord(parsed) ? parseAuditView(parsed.audit) : null;
}
