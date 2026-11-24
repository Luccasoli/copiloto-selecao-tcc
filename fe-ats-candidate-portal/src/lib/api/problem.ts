export type ProblemDetails = {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  code: string;
  correlationId: string;
  errors?: Array<{ field: string; message: string }>;
};

export function isProblemDetails(value: unknown): value is ProblemDetails {
  if (value == null || typeof value !== "object") return false;
  const o = value as Record<string, unknown>;
  return (
    typeof o.type === "string" &&
    typeof o.title === "string" &&
    typeof o.status === "number" &&
    typeof o.detail === "string" &&
    typeof o.code === "string"
  );
}

/** Candidate-facing copy for known domain rejection codes. */
const PROBLEM_CODE_MESSAGES: Record<string, string> = {
  job_not_open: "Este Job não está aberto para candidaturas.",
  job_not_found: "Job não encontrado.",
  application_not_found: "Application não encontrada.",
  application_conflict: "Você já se candidatou a este Job.",
  incomplete_rubric: "Este Job ainda não está pronto para receber candidaturas.",
  candidate_access_session_invalid: "Sessão inválida. Entre de novo com seu e-mail.",
  candidate_access_session_expired: "Sessão expirada. Entre de novo com seu e-mail.",
  invalid_input: "Os dados enviados são inválidos.",
  idempotency_key_reuse: "Esta operação já foi enviada com outro conteúdo.",
  idempotency_in_progress: "A mesma operação ainda está em andamento. Tente de novo em instantes.",
  operation_not_allowed: "Operação não permitida.",
};

/**
 * Prefer a clear message from `code`; fall back to title/detail.
 * Field validation errors (if any) are appended.
 */
export function formatProblem(problem: ProblemDetails): string {
  const mapped = PROBLEM_CODE_MESSAGES[problem.code];
  const base = mapped ?? `${problem.title} — ${problem.detail}`;
  const fields = problem.errors?.map((e) => `${e.field}: ${e.message}`).join("; ") ?? "";
  return fields ? `${base} (${fields})` : base;
}
