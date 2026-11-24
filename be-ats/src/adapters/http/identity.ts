import { randomUUID } from "node:crypto";

import type { FastifyReply, FastifyRequest } from "fastify";

import {
  buildExecutionContext,
  type BuildExecutionContextResult,
  type TransportIdentityHeaders,
} from "../../application/build-execution-context.js";
import type { Actor } from "../../domain/actors/actor.js";
import { isUuid } from "../../application/uuid.js";
import { createProblemDetails } from "./problem-details.js";
import { extractBearerToken, headerValue, sendProblem } from "./http-helpers.js";

export async function resolveIdentity(
  request: FastifyRequest,
  deps: {
    authenticate: (token: string) => Promise<Actor | null>;
    findActorById: (id: string) => Promise<Actor | null>;
    auditOperationExists: (operationId: string) => Promise<boolean>;
  },
): Promise<BuildExecutionContextResult> {
  const headers: TransportIdentityHeaders = {};
  const correlationId = headerValue(request.headers["correlation-id"]);
  const causationId = headerValue(request.headers["causation-id"]);
  const delegatedRecruiterId = headerValue(
    request.headers["delegated-recruiter-id"],
  );

  if (correlationId !== undefined) {
    headers.correlationId = correlationId;
  }
  if (causationId !== undefined) {
    headers.causationId = causationId;
  }
  if (delegatedRecruiterId !== undefined) {
    headers.delegatedRecruiterId = delegatedRecruiterId;
  }

  return buildExecutionContext({
    authenticate: deps.authenticate,
    findActorById: deps.findActorById,
    auditOperationExists: deps.auditOperationExists,
    bearerToken: extractBearerToken(request.headers.authorization),
    headers,
  });
}

export function sendIdentityFailure(
  reply: FastifyReply,
  request: FastifyRequest,
  identity: Exclude<BuildExecutionContextResult, { outcome: "authenticated" }>,
) {
  const requestCorrelationId = headerValue(request.headers["correlation-id"]);
  const correlationId =
    requestCorrelationId !== undefined && isUuid(requestCorrelationId)
      ? requestCorrelationId
      : randomUUID();
  reply.header("Correlation-Id", correlationId);

  if (identity.outcome === "unauthenticated") {
    return sendProblem(
      reply,
      createProblemDetails({
        type: "https://httpstatuses.com/401",
        title: "Unauthorized",
        status: 401,
        detail: "Authentication is required.",
        instance: request.url,
        code: "unauthenticated",
        correlationId,
      }),
    );
  }

  const status =
    identity.code === "invalid_correlation_id" ||
    identity.code === "invalid_causation_id"
      ? 400
      : 403;

  return sendProblem(
    reply,
    createProblemDetails({
      type: `https://httpstatuses.com/${String(status)}`,
      title: status === 400 ? "Bad Request" : "Forbidden",
      status,
      detail: "The request could not be authorized.",
      instance: request.url,
      code: identity.code,
      correlationId,
    }),
  );
}
