import { randomUUID } from "node:crypto";

import type { Static } from "@sinclair/typebox";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import type { AtsApplication } from "../../application/ats-application.js";
import {
  isCandidateAccessChallengeRepresentation,
  isCandidateAccessSessionRepresentation,
  isCandidateAccessSessionRevocationRepresentation,
  isCandidateApplicationRepresentation,
} from "../../application/ats-application.js";
import { isUuid } from "../../application/uuid.js";
import type { Actor } from "../../domain/actors/actor.js";
import { buildApplicationEtag } from "./application-etag.js";
import {
  extractBearerToken,
  headerValue,
  sendExecuteRejection,
  sendProblem,
} from "./http-helpers.js";
import {
  buildIdempotencyFingerprint,
  createCandidateApplicationRouteContract,
  CreateCandidateApplicationBodySchema,
  getJobApplyProjectionRouteContract,
  getMyApplicationRouteContract,
  lastAccessChallengeRouteContract,
  listMyApplicationsRouteContract,
  requestCandidateAccessRouteContract,
  RequestCandidateAccessBodySchema,
  revokeCandidateAccessSessionRouteContract,
  verifyCandidateAccessRouteContract,
  VerifyCandidateAccessBodySchema,
} from "./openapi.js";
import { createProblemDetails } from "./problem-details.js";

type RequestCandidateAccessBody = Static<typeof RequestCandidateAccessBodySchema>;
type VerifyCandidateAccessBody = Static<typeof VerifyCandidateAccessBodySchema>;
type CreateCandidateApplicationBody = Static<
  typeof CreateCandidateApplicationBodySchema
>;
type JobIdParams = { jobId: string };
type ApplicationIdParams = { applicationId: string };
type ListMyApplicationsQuerystring = { limit?: string; cursor?: string };

export interface CandidatePortalRouteDependencies {
  application: AtsApplication;
  resolvePortalActor?: () => Promise<Actor | null>;
  captureLastAccessChallenge?: () => {
    email: string;
    token: string;
    expiresAt: Date;
  } | null;
  auditOperationExists?: (operationId: string) => Promise<boolean>;
}

type PortalContextResult =
  | { outcome: "ok"; actor: Actor; correlationId: string; causationId?: string }
  | { outcome: "unavailable" }
  | {
      outcome: "rejected";
      code: "invalid_correlation_id" | "invalid_causation_id";
      correlationId: string;
    };

/** Best-effort Correlation-Id for error responses issued before context resolution. */
function fallbackCorrelationId(request: FastifyRequest): string {
  const header = headerValue(request.headers["correlation-id"]);
  return header !== undefined && isUuid(header) ? header : randomUUID();
}

async function resolvePortalRouteContext(
  request: FastifyRequest,
  deps: CandidatePortalRouteDependencies,
): Promise<PortalContextResult> {
  const portalActor =
    deps.resolvePortalActor === undefined
      ? null
      : await deps.resolvePortalActor();
  if (portalActor === null) {
    return { outcome: "unavailable" };
  }

  const correlationHeader = headerValue(request.headers["correlation-id"]);
  let correlationId: string;
  if (correlationHeader === undefined) {
    correlationId = randomUUID();
  } else if (!isUuid(correlationHeader)) {
    return {
      outcome: "rejected",
      code: "invalid_correlation_id",
      correlationId: fallbackCorrelationId(request),
    };
  } else {
    correlationId = correlationHeader;
  }

  const causationHeader = headerValue(request.headers["causation-id"]);
  let causationId: string | undefined;
  if (causationHeader !== undefined) {
    if (!isUuid(causationHeader)) {
      return {
        outcome: "rejected",
        code: "invalid_causation_id",
        correlationId,
      };
    }
    const exists =
      deps.auditOperationExists === undefined
        ? true
        : await deps.auditOperationExists(causationHeader);
    if (!exists) {
      return {
        outcome: "rejected",
        code: "invalid_causation_id",
        correlationId,
      };
    }
    causationId = causationHeader;
  }

  return {
    outcome: "ok",
    actor: portalActor,
    correlationId,
    ...(causationId === undefined ? {} : { causationId }),
  };
}

function sendPortalActorUnavailable(
  reply: FastifyReply,
  request: FastifyRequest,
) {
  const correlationId = fallbackCorrelationId(request);
  reply.header("Correlation-Id", correlationId);
  return sendProblem(
    reply,
    createProblemDetails({
      type: "https://httpstatuses.com/503",
      title: "Service Unavailable",
      status: 503,
      detail: "The candidate portal automation Actor is not configured.",
      instance: request.url,
      code: "portal_actor_unavailable",
      correlationId,
    }),
  );
}

function sendPortalContextRejection(
  reply: FastifyReply,
  request: FastifyRequest,
  rejection: Extract<PortalContextResult, { outcome: "rejected" }>,
) {
  reply.header("Correlation-Id", rejection.correlationId);
  return sendProblem(
    reply,
    createProblemDetails({
      type: "https://httpstatuses.com/400",
      title: "Bad Request",
      status: 400,
      detail: "The request could not be authorized.",
      instance: request.url,
      code: rejection.code,
      correlationId: rejection.correlationId,
    }),
  );
}

function sendSessionBearerMissing(
  reply: FastifyReply,
  request: FastifyRequest,
  correlationId: string,
) {
  reply.header("Correlation-Id", correlationId);
  return sendProblem(
    reply,
    createProblemDetails({
      type: "https://httpstatuses.com/401",
      title: "Unauthorized",
      status: 401,
      detail: "A Candidate Access Session Bearer token is required.",
      instance: request.url,
      code: "unauthenticated",
      correlationId,
    }),
  );
}

function sendIdempotencyKeyRequired(
  reply: FastifyReply,
  request: FastifyRequest,
  correlationId: string,
) {
  reply.header("Correlation-Id", correlationId);
  return sendProblem(
    reply,
    createProblemDetails({
      type: "https://httpstatuses.com/400",
      title: "Bad Request",
      status: 400,
      detail: "Idempotency-Key is required.",
      instance: request.url,
      code: "idempotency_key_required",
      correlationId,
    }),
  );
}

export function registerCandidatePortalRoutes(
  server: FastifyInstance,
  deps: CandidatePortalRouteDependencies,
): void {
  server.post(
    "/v1/candidate-access/request",
    {
      schema: {
        body: requestCandidateAccessRouteContract.body,
        response: requestCandidateAccessRouteContract.response,
      },
    },
    async (request, reply) => {
      const resolved = await resolvePortalRouteContext(request, deps);
      if (resolved.outcome === "unavailable") {
        return sendPortalActorUnavailable(reply, request);
      }
      if (resolved.outcome === "rejected") {
        return sendPortalContextRejection(reply, request, resolved);
      }
      reply.header("Correlation-Id", resolved.correlationId);

      const idempotencyKey = headerValue(request.headers["idempotency-key"]);
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return sendIdempotencyKeyRequired(
          reply,
          request,
          resolved.correlationId,
        );
      }

      const body = request.body as RequestCandidateAccessBody;
      const result = await deps.application.execute(
        { type: "requestCandidateAccess", email: body.email },
        {
          actor: resolved.actor,
          correlationId: resolved.correlationId,
          ...(resolved.causationId === undefined
            ? {}
            : { causationId: resolved.causationId }),
          idempotency: {
            key: idempotencyKey,
            fingerprint: buildIdempotencyFingerprint({
              method: "POST",
              path: "/v1/candidate-access/request",
              body,
            }),
          },
        },
      );

      if (result.outcome === "rejected") {
        if (result.operationId !== undefined) {
          reply.header("Operation-Id", result.operationId);
        }
        return sendExecuteRejection(
          reply,
          request,
          result.code,
          resolved.correlationId,
        );
      }

      if (!isCandidateAccessChallengeRepresentation(result.value)) {
        throw new Error("expected CandidateAccessChallengeRepresentation");
      }

      reply.header("Operation-Id", result.operationId);
      return reply.code(201).send(result.value);
    },
  );

  server.post(
    "/v1/candidate-access/verify",
    {
      schema: {
        body: verifyCandidateAccessRouteContract.body,
        response: verifyCandidateAccessRouteContract.response,
      },
    },
    async (request, reply) => {
      const resolved = await resolvePortalRouteContext(request, deps);
      if (resolved.outcome === "unavailable") {
        return sendPortalActorUnavailable(reply, request);
      }
      if (resolved.outcome === "rejected") {
        return sendPortalContextRejection(reply, request, resolved);
      }
      reply.header("Correlation-Id", resolved.correlationId);

      const idempotencyKey = headerValue(request.headers["idempotency-key"]);
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return sendIdempotencyKeyRequired(
          reply,
          request,
          resolved.correlationId,
        );
      }

      const body = request.body as VerifyCandidateAccessBody;
      const result = await deps.application.execute(
        {
          type: "verifyCandidateAccess",
          email: body.email,
          token: body.token,
          ...(body.name === undefined ? {} : { name: body.name }),
        },
        {
          actor: resolved.actor,
          correlationId: resolved.correlationId,
          ...(resolved.causationId === undefined
            ? {}
            : { causationId: resolved.causationId }),
          idempotency: {
            key: idempotencyKey,
            fingerprint: buildIdempotencyFingerprint({
              method: "POST",
              path: "/v1/candidate-access/verify",
              body,
            }),
          },
        },
      );

      if (result.outcome === "rejected") {
        if (result.operationId !== undefined) {
          reply.header("Operation-Id", result.operationId);
        }
        return sendExecuteRejection(
          reply,
          request,
          result.code,
          resolved.correlationId,
        );
      }

      if (!isCandidateAccessSessionRepresentation(result.value)) {
        throw new Error("expected CandidateAccessSessionRepresentation");
      }

      reply.header("Operation-Id", result.operationId);
      return reply.code(201).send(result.value);
    },
  );

  server.post(
    "/v1/candidate-access/revoke",
    {
      schema: {
        body: revokeCandidateAccessSessionRouteContract.body,
        response: revokeCandidateAccessSessionRouteContract.response,
      },
    },
    async (request, reply) => {
      const resolved = await resolvePortalRouteContext(request, deps);
      if (resolved.outcome === "unavailable") {
        return sendPortalActorUnavailable(reply, request);
      }
      if (resolved.outcome === "rejected") {
        return sendPortalContextRejection(reply, request, resolved);
      }
      reply.header("Correlation-Id", resolved.correlationId);

      const sessionToken = extractBearerToken(request.headers.authorization);
      if (sessionToken === undefined) {
        return sendSessionBearerMissing(reply, request, resolved.correlationId);
      }

      const idempotencyKey = headerValue(request.headers["idempotency-key"]);
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return sendIdempotencyKeyRequired(
          reply,
          request,
          resolved.correlationId,
        );
      }

      const result = await deps.application.execute(
        { type: "revokeCandidateAccessSession", sessionToken },
        {
          actor: resolved.actor,
          correlationId: resolved.correlationId,
          ...(resolved.causationId === undefined
            ? {}
            : { causationId: resolved.causationId }),
          idempotency: {
            key: idempotencyKey,
            fingerprint: buildIdempotencyFingerprint({
              method: "POST",
              path: "/v1/candidate-access/revoke",
              body: {},
            }),
          },
        },
      );

      if (result.outcome === "rejected") {
        if (result.operationId !== undefined) {
          reply.header("Operation-Id", result.operationId);
        }
        return sendExecuteRejection(
          reply,
          request,
          result.code,
          resolved.correlationId,
        );
      }

      if (!isCandidateAccessSessionRevocationRepresentation(result.value)) {
        throw new Error(
          "expected CandidateAccessSessionRevocationRepresentation",
        );
      }

      reply.header("Operation-Id", result.operationId);
      return reply.code(200).send(result.value);
    },
  );

  if (deps.captureLastAccessChallenge !== undefined) {
    const captureLastAccessChallenge = deps.captureLastAccessChallenge;
    server.get(
      "/v1/candidate-access/last-challenge",
      {
        schema: {
          response: lastAccessChallengeRouteContract.response,
        },
      },
      (request, reply) => {
        const correlationId = fallbackCorrelationId(request);
        reply.header("Correlation-Id", correlationId);

        const captured = captureLastAccessChallenge();
        if (captured === null) {
          return sendProblem(
            reply,
            createProblemDetails({
              type: "https://httpstatuses.com/404",
              title: "Not Found",
              status: 404,
              detail: "No access challenge has been captured yet.",
              instance: request.url,
              code: "access_challenge_not_found",
              correlationId,
            }),
          );
        }

        return reply.code(200).send({
          email: captured.email,
          token: captured.token,
          expiresAt: captured.expiresAt.toISOString(),
        });
      },
    );
  }

  server.get(
    "/v1/jobs/:jobId/apply",
    {
      schema: {
        params: getJobApplyProjectionRouteContract.params,
        response: getJobApplyProjectionRouteContract.response,
      },
    },
    async (request, reply) => {
      const resolved = await resolvePortalRouteContext(request, deps);
      if (resolved.outcome === "unavailable") {
        return sendPortalActorUnavailable(reply, request);
      }
      if (resolved.outcome === "rejected") {
        return sendPortalContextRejection(reply, request, resolved);
      }
      reply.header("Correlation-Id", resolved.correlationId);

      const sessionToken = extractBearerToken(request.headers.authorization);
      if (sessionToken === undefined) {
        return sendSessionBearerMissing(reply, request, resolved.correlationId);
      }

      const params = request.params as JobIdParams;
      const result = await deps.application.query(
        {
          type: "getJobApplyProjection",
          sessionToken,
          jobId: params.jobId,
        },
        {
          actor: resolved.actor,
          correlationId: resolved.correlationId,
          ...(resolved.causationId === undefined
            ? {}
            : { causationId: resolved.causationId }),
        },
      );

      if (result.outcome === "rejected") {
        return sendExecuteRejection(
          reply,
          request,
          result.code,
          resolved.correlationId,
        );
      }

      return result.value;
    },
  );

  server.post(
    "/v1/candidate-applications",
    {
      schema: {
        body: createCandidateApplicationRouteContract.body,
        response: createCandidateApplicationRouteContract.response,
      },
    },
    async (request, reply) => {
      const resolved = await resolvePortalRouteContext(request, deps);
      if (resolved.outcome === "unavailable") {
        return sendPortalActorUnavailable(reply, request);
      }
      if (resolved.outcome === "rejected") {
        return sendPortalContextRejection(reply, request, resolved);
      }
      reply.header("Correlation-Id", resolved.correlationId);

      const sessionToken = extractBearerToken(request.headers.authorization);
      if (sessionToken === undefined) {
        return sendSessionBearerMissing(reply, request, resolved.correlationId);
      }

      const idempotencyKey = headerValue(request.headers["idempotency-key"]);
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return sendIdempotencyKeyRequired(
          reply,
          request,
          resolved.correlationId,
        );
      }

      const body = request.body as CreateCandidateApplicationBody;
      const result = await deps.application.execute(
        {
          type: "createCandidateApplication",
          sessionToken,
          jobId: body.jobId,
          resumeSnapshot: body.resumeSnapshot,
          screeningAnswers: body.screeningAnswers,
        },
        {
          actor: resolved.actor,
          correlationId: resolved.correlationId,
          ...(resolved.causationId === undefined
            ? {}
            : { causationId: resolved.causationId }),
          idempotency: {
            key: idempotencyKey,
            fingerprint: buildIdempotencyFingerprint({
              method: "POST",
              path: "/v1/candidate-applications",
              body,
            }),
          },
        },
      );

      if (result.outcome === "rejected") {
        if (result.operationId !== undefined) {
          reply.header("Operation-Id", result.operationId);
        }
        return sendExecuteRejection(
          reply,
          request,
          result.code,
          resolved.correlationId,
        );
      }

      if (!isCandidateApplicationRepresentation(result.value)) {
        throw new Error("expected CandidateApplicationRepresentation");
      }
      const value = result.value;
      reply.header("Operation-Id", result.operationId);
      reply.header("Location", `/v1/me/applications/${value.id}`);
      reply.header(
        "ETag",
        buildApplicationEtag({
          applicationId: value.id,
          version: value.version,
        }),
      );
      return reply.code(201).send(value);
    },
  );

  server.get(
    "/v1/me/applications",
    {
      schema: {
        querystring: listMyApplicationsRouteContract.querystring,
        response: listMyApplicationsRouteContract.response,
      },
    },
    async (request, reply) => {
      const resolved = await resolvePortalRouteContext(request, deps);
      if (resolved.outcome === "unavailable") {
        return sendPortalActorUnavailable(reply, request);
      }
      if (resolved.outcome === "rejected") {
        return sendPortalContextRejection(reply, request, resolved);
      }
      reply.header("Correlation-Id", resolved.correlationId);

      const sessionToken = extractBearerToken(request.headers.authorization);
      if (sessionToken === undefined) {
        return sendSessionBearerMissing(reply, request, resolved.correlationId);
      }

      const query = request.query as ListMyApplicationsQuerystring;
      const result = await deps.application.query(
        {
          type: "listMyApplications",
          sessionToken,
          ...(query.limit === undefined
            ? {}
            : { limit: Number(query.limit) }),
          ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
        },
        {
          actor: resolved.actor,
          correlationId: resolved.correlationId,
          ...(resolved.causationId === undefined
            ? {}
            : { causationId: resolved.causationId }),
        },
      );

      if (result.outcome === "rejected") {
        return sendExecuteRejection(
          reply,
          request,
          result.code,
          resolved.correlationId,
        );
      }

      return result.value;
    },
  );

  server.get(
    "/v1/me/applications/:applicationId",
    {
      schema: {
        params: getMyApplicationRouteContract.params,
        response: getMyApplicationRouteContract.response,
      },
    },
    async (request, reply) => {
      const resolved = await resolvePortalRouteContext(request, deps);
      if (resolved.outcome === "unavailable") {
        return sendPortalActorUnavailable(reply, request);
      }
      if (resolved.outcome === "rejected") {
        return sendPortalContextRejection(reply, request, resolved);
      }
      reply.header("Correlation-Id", resolved.correlationId);

      const sessionToken = extractBearerToken(request.headers.authorization);
      if (sessionToken === undefined) {
        return sendSessionBearerMissing(reply, request, resolved.correlationId);
      }

      const params = request.params as ApplicationIdParams;
      const result = await deps.application.query(
        {
          type: "getMyApplication",
          sessionToken,
          applicationId: params.applicationId,
        },
        {
          actor: resolved.actor,
          correlationId: resolved.correlationId,
          ...(resolved.causationId === undefined
            ? {}
            : { causationId: resolved.causationId }),
        },
      );

      if (result.outcome === "rejected") {
        return sendExecuteRejection(
          reply,
          request,
          result.code,
          resolved.correlationId,
        );
      }

      if (!isCandidateApplicationRepresentation(result.value)) {
        throw new Error("expected CandidateApplicationRepresentation");
      }
      const value = result.value;
      reply.header(
        "ETag",
        buildApplicationEtag({
          applicationId: value.id,
          version: value.version,
        }),
      );
      return value;
    },
  );
}
