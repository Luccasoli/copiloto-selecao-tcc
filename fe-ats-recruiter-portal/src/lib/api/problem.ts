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

/** Recruiter-facing copy for known domain rejection codes. */
const PROBLEM_CODE_MESSAGES: Record<string, string> = {
  past_target_hire_date:
    "A data-alvo de contratação está no passado. Atualize em Requisição e tente abrir de novo.",
  job_incomplete: "Ainda faltam seções obrigatórias para abrir esta vaga.",
  version_conflict: "Alguém salvou antes de você. Recarregue e tente de novo.",
  configuration_frozen:
    "Processo seletivo / Rubrica de avaliação estão congelados após a primeira inscrição.",
  invalid_status_transition: "Essa transição de status não é permitida no estado atual.",
  job_not_open: "A vaga precisa estar aberta para esta ação.",
  job_not_found: "Vaga não encontrada.",
  job_template_not_found: "Modelo de vaga não encontrado.",
  candidate_not_found: "Candidato não encontrado.",
  application_not_found: "Inscrição não encontrada.",
  application_conflict: "Já existe inscrição para este candidato e vaga.",
  application_not_active: "A inscrição precisa estar ativa para esta ação.",
  incomplete_rubric: "A rubrica de avaliação está incompleta para abrir ou candidatar.",
  email_conflict: "Já existe um candidato com este e-mail.",
  stage_has_criteria: "Não é possível remover uma etapa que ainda tem critérios.",
  same_stage: "A inscrição já está nesta etapa.",
  stage_not_in_process: "A etapa escolhida não pertence ao processo seletivo desta vaga.",
  idempotency_key_reuse: "Esta chave de idempotência já foi usada com outro payload.",
  idempotency_in_progress: "A mesma operação ainda está em andamento. Tente de novo em instantes.",
  operation_not_allowed: "Este recrutador não tem permissão para esta operação.",
  invalid_input: "Os dados enviados são inválidos.",
  incomplete_responses:
    "Informe nota e evidência para todos os critérios da etapa atual.",
  supersede_forbidden:
    "Só é possível substituir uma avaliação sua na etapa atual.",
  supersede_conflict:
    "Essa avaliação já foi substituída. Escolha outra ou grave sem correção.",
  supersede_not_found: "Avaliação a substituir não encontrada.",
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
