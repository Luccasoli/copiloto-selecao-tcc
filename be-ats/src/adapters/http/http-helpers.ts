import type { FastifyReply, FastifyRequest } from "fastify";

import { createProblemDetails } from "./problem-details.js";

/** Shared Fastify request/response helpers used by both recruiter and candidate portal routes. */

export function headerValue(
  value: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

export function extractBearerToken(
  authorization: string | string[] | undefined,
): string | undefined {
  const value = headerValue(authorization);
  if (value === undefined) {
    return undefined;
  }

  const match = /^Bearer\s+(.+)$/i.exec(value);
  return match?.[1];
}

export function sendProblem(
  reply: FastifyReply,
  problem: ReturnType<typeof createProblemDetails>,
) {
  return reply
    .code(problem.status)
    .type("application/problem+json")
    .send(problem);
}

export function resolveRejectionStatus(code: string): number {
  return code === "operation_not_allowed"
    ? 403
    : code === "job_not_found" ||
        code === "job_template_not_found" ||
        code === "candidate_not_found" ||
        code === "application_not_found" ||
        code === "supersede_not_found"
      ? 404
      : code === "version_conflict"
        ? 412
        : code === "candidate_access_session_invalid" ||
            code === "candidate_access_session_expired"
          ? 401
          : code === "idempotency_key_reuse" ||
              code === "idempotency_in_progress" ||
              code === "configuration_frozen" ||
              code === "stage_has_criteria" ||
              code === "invalid_status_transition" ||
              code === "email_conflict" ||
              code === "application_conflict" ||
              code === "job_not_open" ||
              code === "incomplete_rubric" ||
              code === "same_stage" ||
              code === "stage_not_in_process" ||
              code === "application_not_active" ||
              code === "cited_evaluation_not_found" ||
              code === "supersede_conflict" ||
              code === "supersede_forbidden" ||
              code === "future_occurred_at" ||
              code === "unknown_participant_actor" ||
              code === "job_incomplete" ||
              code === "past_target_hire_date"
            ? 409
            : 400;
}

export function sendExecuteRejection(
  reply: FastifyReply,
  request: FastifyRequest,
  code: string,
  correlationId: string,
) {
  const status = resolveRejectionStatus(code);

  return sendProblem(
    reply,
    createProblemDetails({
      type: `https://httpstatuses.com/${String(status)}`,
      title:
        status === 403
          ? "Forbidden"
          : status === 401
            ? "Unauthorized"
            : status === 404
              ? "Not Found"
              : status === 412
                ? "Precondition Failed"
                : status === 409
                  ? "Conflict"
                  : "Bad Request",
      status,
      detail: "The command could not be completed.",
      instance: request.url,
      code,
      correlationId,
    }),
  );
}
