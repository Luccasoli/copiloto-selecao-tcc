import { randomUUID } from "node:crypto";

import { Type, type Static } from "@sinclair/typebox";
import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
  type FastifyServerOptions,
} from "fastify";

import type { AtsApplication } from "../../application/ats-application.js";
import {
  isApplicationDetailRepresentation,
  isApplicationNoteRepresentation,
  isApplicationRepresentation,
  isApplicationStatusChangeRepresentation,
  isEvaluationRepresentation,
  isInterviewRepresentation,
  isMoveApplicationRepresentation,
} from "../../application/ats-application.js";
import type { Command } from "../../application/contracts/commands.js";
import type { Actor } from "../../domain/actors/actor.js";
import { buildApplicationEtag, parseApplicationIfMatch } from "./application-etag.js";
import { buildCandidateEtag, parseCandidateIfMatch } from "./candidate-etag.js";
import { buildJobEtag, parseJobIfMatch } from "./job-etag.js";
import {
  buildJobTemplateEtag,
  parseJobTemplateIfMatch,
} from "./job-template-etag.js";
import {
  buildIdempotencyFingerprint,
  buildOpenApiDocument,
  createApplicationRouteContract,
  CreateApplicationBodySchema,
  createCandidateRouteContract,
  CreateCandidateBodySchema,
  createJobRouteContract,
  CreateJobBodySchema,
  createJobFromTemplateRouteContract,
  CreateJobFromTemplateBodySchema,
  createJobTemplateRouteContract,
  CreateJobTemplateBodySchema,
  createJobTemplateFromJobRouteContract,
  CreateJobTemplateFromJobBodySchema,
  duplicateJobRouteContract,
  DuplicateJobBodySchema,
  getApplicationRouteContract,
  getCandidateRouteContract,
  getJobRouteContract,
  getJobTemplateRouteContract,
  hireApplicationRouteContract,
  HireApplicationBodySchema,
  jobStatusTransitionRouteContract,
  listApplicationsRouteContract,
  listAuditEntriesRouteContract,
  listCandidatesRouteContract,
  listJobsRouteContract,
  listJobTemplatesRouteContract,
  moveApplicationRouteContract,
  MoveApplicationBodySchema,
  reconfigureEvaluationRubricRouteContract,
  ReconfigureEvaluationRubricBodySchema,
  reconfigureHiringProcessRouteContract,
  ReconfigureHiringProcessBodySchema,
  reconfigureJobTemplateEvaluationRubricRouteContract,
  reconfigureJobTemplateHiringProcessRouteContract,
  rejectApplicationRouteContract,
  RejectApplicationBodySchema,
  reopenApplicationRouteContract,
  ReopenApplicationBodySchema,
  submitEvaluationRouteContract,
  SubmitEvaluationBodySchema,
  recordInterviewRouteContract,
  RecordInterviewBodySchema,
  addApplicationNoteRouteContract,
  AddApplicationNoteBodySchema,
  updateCandidateRouteContract,
  UpdateCandidateBodySchema,
  updateJobBasicsRouteContract,
  UpdateJobBasicsBodySchema,
  updateJobCandidateFormRouteContract,
  UpdateJobCandidateFormBodySchema,
  updateJobCompensationRouteContract,
  UpdateJobCompensationBodySchema,
  updateJobDetailsRouteContract,
  UpdateJobDetailsBodySchema,
  updateJobHiringTeamRouteContract,
  UpdateJobHiringTeamBodySchema,
  updateJobLocationWorkModeRouteContract,
  UpdateJobLocationWorkModeBodySchema,
  updateJobRequisitionRouteContract,
  UpdateJobRequisitionBodySchema,
  updateJobRoleDetailsRouteContract,
  UpdateJobRoleDetailsBodySchema,
  updateJobTemplateBasicsRouteContract,
  updateJobTemplateCandidateFormRouteContract,
  updateJobTemplateCompensationRouteContract,
  updateJobTemplateHiringTeamRouteContract,
  updateJobTemplateLocationWorkModeRouteContract,
  updateJobTemplateRequisitionRouteContract,
  updateJobTemplateRoleDetailsRouteContract,
  withdrawApplicationRouteContract,
  WithdrawApplicationBodySchema,
} from "./openapi.js";
import { createProblemDetails } from "./problem-details.js";
import { registerCandidatePortalRoutes } from "./candidate-portal-routes.js";
import {
  headerValue,
  sendExecuteRejection,
  sendProblem,
} from "./http-helpers.js";
import { resolveIdentity, sendIdentityFailure } from "./identity.js";
import { registerMcpRoutes } from "../mcp/register.js";
import type { ReadinessProbe } from "./readiness.js";

export type { ReadinessProbe } from "./readiness.js";

type CreateJobBody = Static<typeof CreateJobBodySchema>;
type CreateJobTemplateBody = Static<typeof CreateJobTemplateBodySchema>;
type CreateJobTemplateFromJobBody = Static<
  typeof CreateJobTemplateFromJobBodySchema
>;
type CreateJobFromTemplateBody = Static<typeof CreateJobFromTemplateBodySchema>;
type DuplicateJobBody = Static<typeof DuplicateJobBodySchema>;
type CreateCandidateBody = Static<typeof CreateCandidateBodySchema>;
type CreateApplicationBody = Static<typeof CreateApplicationBodySchema>;
type MoveApplicationBody = Static<typeof MoveApplicationBodySchema>;
type HireApplicationBody = Static<typeof HireApplicationBodySchema>;
type RejectApplicationBody = Static<typeof RejectApplicationBodySchema>;
type WithdrawApplicationBody = Static<typeof WithdrawApplicationBodySchema>;
type ReopenApplicationBody = Static<typeof ReopenApplicationBodySchema>;
type SubmitEvaluationBody = Static<typeof SubmitEvaluationBodySchema>;
type RecordInterviewBody = Static<typeof RecordInterviewBodySchema>;
type AddApplicationNoteBody = Static<typeof AddApplicationNoteBodySchema>;
type UpdateJobDetailsBody = Static<typeof UpdateJobDetailsBodySchema>;
type UpdateJobBasicsBody = Static<typeof UpdateJobBasicsBodySchema>;
type UpdateJobRoleDetailsBody = Static<typeof UpdateJobRoleDetailsBodySchema>;
type UpdateJobLocationWorkModeBody = Static<
  typeof UpdateJobLocationWorkModeBodySchema
>;
type UpdateJobCompensationBody = Static<typeof UpdateJobCompensationBodySchema>;
type UpdateJobRequisitionBody = Static<typeof UpdateJobRequisitionBodySchema>;
type UpdateJobHiringTeamBody = Static<typeof UpdateJobHiringTeamBodySchema>;
type UpdateJobCandidateFormBody = Static<
  typeof UpdateJobCandidateFormBodySchema
>;
type UpdateCandidateBody = Static<typeof UpdateCandidateBodySchema>;
type ReconfigureHiringProcessBody = Static<
  typeof ReconfigureHiringProcessBodySchema
>;
type ReconfigureEvaluationRubricBody = Static<
  typeof ReconfigureEvaluationRubricBodySchema
>;
type JobIdParams = { jobId: string };
type JobTemplateIdParams = { templateId: string };
type CandidateIdParams = { candidateId: string };
type ApplicationIdParams = { applicationId: string };
type ListJobsQuerystring = {
  status?: "draft" | "open" | "closed";
  limit?: string;
  cursor?: string;
};
type ListJobTemplatesQuerystring = {
  limit?: string;
  cursor?: string;
};
type ListCandidatesQuerystring = {
  q?: string;
  limit?: string;
  cursor?: string;
};
type ListApplicationsQuerystring = {
  jobId?: string;
  candidateId?: string;
  status?: "active" | "hired" | "rejected" | "withdrawn";
  currentStageId?: string;
  limit?: string;
  cursor?: string;
};
type ListAuditEntriesQuerystring = {
  occurredFrom?: string;
  occurredTo?: string;
  actorId?: string;
  actorType?: "recruiter" | "automation";
  operationName?: string;
  resourceType?: string;
  resourceId?: string;
  result?: "succeeded" | "rejected";
  correlationId?: string;
  limit?: string;
  cursor?: string;
};

const healthyResponse = Type.Object(
  { status: Type.Literal("ok") },
  { additionalProperties: false },
);

const unavailableResponse = Type.Object(
  { status: Type.Literal("not_ready") },
  { additionalProperties: false },
);

export interface HttpServerDependencies {
  readiness: ReadinessProbe;
  application?: AtsApplication;
  authenticate?: (token: string) => Promise<Actor | null>;
  findActorById?: (id: string) => Promise<Actor | null>;
  auditOperationExists?: (operationId: string) => Promise<boolean>;
  resolvePortalActor?: () => Promise<Actor | null>;
  captureLastAccessChallenge?: () => {
    email: string;
    token: string;
    expiresAt: Date;
  } | null;
  logger?: FastifyServerOptions["logger"];
}

export function buildHttpServer(
  readinessOrDeps: ReadinessProbe | HttpServerDependencies,
  maybeLogger: FastifyServerOptions["logger"] = false,
): FastifyInstance {
  const deps = normalizeDependencies(readinessOrDeps, maybeLogger);
  const server = Fastify({
    logger: deps.logger ?? false,
    ajv: {
      customOptions: {
        removeAdditional: false,
        coerceTypes: false,
        allErrors: true,
      },
    },
  });

  server.setErrorHandler((error: FastifyError, request, reply) => {
    const correlationId =
      headerValue(request.headers["correlation-id"]) ?? randomUUID();
    reply.header("Correlation-Id", correlationId);

    if (error.validation !== undefined) {
      return sendProblem(
        reply,
        createProblemDetails({
          type: "https://httpstatuses.com/400",
          title: "Bad Request",
          status: 400,
          detail: "Request validation failed.",
          instance: request.url,
          code: "invalid_input",
          correlationId,
          errors: error.validation.map((issue) => {
            const missingProperty = issue.params["missingProperty"];
            return {
              field:
                issue.instancePath ||
                (typeof missingProperty === "string" ? missingProperty : ""),
              message: issue.message ?? "Invalid value",
            };
          }),
        }),
      );
    }

    request.log.error({ err: error }, "Unhandled request failure");
    return sendProblem(
      reply,
      createProblemDetails({
        type: "https://httpstatuses.com/500",
        title: "Internal Server Error",
        status: 500,
        detail: "An unexpected error occurred.",
        instance: request.url,
        code: "internal_error",
        correlationId,
      }),
    );
  });

  server.get(
    "/health/live",
    {
      schema: {
        response: {
          200: healthyResponse,
        },
      },
    },
    () => ({ status: "ok" as const }),
  );

  server.get(
    "/health/ready",
    {
      schema: {
        response: {
          200: healthyResponse,
          503: unavailableResponse,
        },
      },
    },
    async (_request, reply) => {
      try {
        if (await deps.readiness.isReady()) {
          return { status: "ok" as const };
        }
      } catch {
        server.log.warn("Readiness probe failed");
      }

      return reply.code(503).send({ status: "not_ready" as const });
    },
  );

  server.get("/openapi.json", () => buildOpenApiDocument());

  if (
    deps.application !== undefined &&
    deps.authenticate !== undefined &&
    deps.findActorById !== undefined &&
    deps.auditOperationExists !== undefined
  ) {
    registerAuthenticatedRoutes(server, {
      application: deps.application,
      authenticate: deps.authenticate,
      findActorById: deps.findActorById,
      auditOperationExists: deps.auditOperationExists,
    });
    registerMcpRoutes(server, {
      application: deps.application,
      authenticate: deps.authenticate,
      findActorById: deps.findActorById,
      auditOperationExists: deps.auditOperationExists,
    });
  }

  if (deps.application !== undefined) {
    registerCandidatePortalRoutes(server, {
      application: deps.application,
      ...(deps.resolvePortalActor === undefined
        ? {}
        : { resolvePortalActor: deps.resolvePortalActor }),
      ...(deps.captureLastAccessChallenge === undefined
        ? {}
        : { captureLastAccessChallenge: deps.captureLastAccessChallenge }),
      ...(deps.auditOperationExists === undefined
        ? {}
        : { auditOperationExists: deps.auditOperationExists }),
    });
  }

  return server;
}

function registerAuthenticatedRoutes(
  server: FastifyInstance,
  deps: {
    application: AtsApplication;
    authenticate: (token: string) => Promise<Actor | null>;
    findActorById: (id: string) => Promise<Actor | null>;
    auditOperationExists: (operationId: string) => Promise<boolean>;
  },
): void {
  server.get(
    "/v1/candidates",
    {
      schema: {
        querystring: listCandidatesRouteContract.querystring,
        response: listCandidatesRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const query = request.query as ListCandidatesQuerystring;
      const result = await deps.application.query(
        {
          type: "listCandidates",
          ...(query.q === undefined ? {} : { q: query.q }),
          ...(query.limit === undefined
            ? {}
            : { limit: Number(query.limit) }),
          ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
        },
        identity.context,
      );

      if (result.outcome === "rejected") {
        const status =
          result.code === "operation_not_allowed" ? 403 : 400;
        return sendProblem(
          reply,
          createProblemDetails({
            type: `https://httpstatuses.com/${String(status)}`,
            title: status === 403 ? "Forbidden" : "Bad Request",
            status,
            detail:
              status === 403
                ? "The Actor is not allowed to perform this operation."
                : "The query could not be completed.",
            instance: request.url,
            code: result.code,
            correlationId: identity.context.correlationId,
          }),
        );
      }

      return result.value;
    },
  );

  server.post(
    "/v1/candidates",
    {
      schema: {
        body: createCandidateRouteContract.body,
        response: createCandidateRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const idempotencyKey = headerValue(request.headers["idempotency-key"]);
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return sendProblem(
          reply,
          createProblemDetails({
            type: "https://httpstatuses.com/400",
            title: "Bad Request",
            status: 400,
            detail: "Idempotency-Key is required.",
            instance: request.url,
            code: "idempotency_key_required",
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const body = request.body as CreateCandidateBody;
      const result = await deps.application.execute(
        {
          type: "createCandidate",
          name: body.name,
          email: body.email,
        },
        {
          ...identity.context,
          idempotency: {
            key: idempotencyKey,
            fingerprint: buildIdempotencyFingerprint({
              method: "POST",
              path: "/v1/candidates",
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
          identity.context.correlationId,
        );
      }

      reply.header("Operation-Id", result.operationId);
      reply.header("Location", `/v1/candidates/${result.value.id}`);
      reply.header(
        "ETag",
        buildCandidateEtag({
          candidateId: result.value.id,
          version: result.value.version,
        }),
      );
      return reply.code(201).send(result.value);
    },
  );

  server.get(
    "/v1/audit-entries",
    {
      schema: {
        querystring: listAuditEntriesRouteContract.querystring,
        response: listAuditEntriesRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const query = request.query as ListAuditEntriesQuerystring;
      const result = await deps.application.query(
        {
          type: "listAuditEntries",
          ...(query.occurredFrom === undefined
            ? {}
            : { occurredFrom: query.occurredFrom }),
          ...(query.occurredTo === undefined
            ? {}
            : { occurredTo: query.occurredTo }),
          ...(query.actorId === undefined ? {} : { actorId: query.actorId }),
          ...(query.actorType === undefined
            ? {}
            : { actorType: query.actorType }),
          ...(query.operationName === undefined
            ? {}
            : { operationName: query.operationName }),
          ...(query.resourceType === undefined
            ? {}
            : { resourceType: query.resourceType }),
          ...(query.resourceId === undefined
            ? {}
            : { resourceId: query.resourceId }),
          ...(query.result === undefined ? {} : { result: query.result }),
          ...(query.correlationId === undefined
            ? {}
            : { correlationId: query.correlationId }),
          ...(query.limit === undefined
            ? {}
            : { limit: Number(query.limit) }),
          ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
        },
        identity.context,
      );

      if (result.outcome === "rejected") {
        const status =
          result.code === "operation_not_allowed" ? 403 : 400;
        return sendProblem(
          reply,
          createProblemDetails({
            type: `https://httpstatuses.com/${String(status)}`,
            title: status === 403 ? "Forbidden" : "Bad Request",
            status,
            detail:
              status === 403
                ? "The Actor is not allowed to perform this operation."
                : "The query could not be completed.",
            instance: request.url,
            code: result.code,
            correlationId: identity.context.correlationId,
          }),
        );
      }

      return result.value;
    },
  );

  server.get(
    "/v1/applications",
    {
      schema: {
        querystring: listApplicationsRouteContract.querystring,
        response: listApplicationsRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const query = request.query as ListApplicationsQuerystring;
      const result = await deps.application.query(
        {
          type: "listApplications",
          ...(query.jobId === undefined ? {} : { jobId: query.jobId }),
          ...(query.candidateId === undefined
            ? {}
            : { candidateId: query.candidateId }),
          ...(query.status === undefined ? {} : { status: query.status }),
          ...(query.currentStageId === undefined
            ? {}
            : { currentStageId: query.currentStageId }),
          ...(query.limit === undefined
            ? {}
            : { limit: Number(query.limit) }),
          ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
        },
        identity.context,
      );

      if (result.outcome === "rejected") {
        const status =
          result.code === "operation_not_allowed" ? 403 : 400;
        return sendProblem(
          reply,
          createProblemDetails({
            type: `https://httpstatuses.com/${String(status)}`,
            title: status === 403 ? "Forbidden" : "Bad Request",
            status,
            detail:
              status === 403
                ? "The Actor is not allowed to perform this operation."
                : "The query could not be completed.",
            instance: request.url,
            code: result.code,
            correlationId: identity.context.correlationId,
          }),
        );
      }

      return result.value;
    },
  );

  server.post(
    "/v1/applications",
    {
      schema: {
        body: createApplicationRouteContract.body,
        response: createApplicationRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const idempotencyKey = headerValue(request.headers["idempotency-key"]);
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return sendProblem(
          reply,
          createProblemDetails({
            type: "https://httpstatuses.com/400",
            title: "Bad Request",
            status: 400,
            detail: "Idempotency-Key is required.",
            instance: request.url,
            code: "idempotency_key_required",
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const body = request.body as CreateApplicationBody;
      const result = await deps.application.execute(
        {
          type: "createApplication",
          candidateId: body.candidateId,
          jobId: body.jobId,
          resumeSnapshot: body.resumeSnapshot,
          screeningAnswers: body.screeningAnswers,
        },
        {
          ...identity.context,
          idempotency: {
            key: idempotencyKey,
            fingerprint: buildIdempotencyFingerprint({
              method: "POST",
              path: "/v1/applications",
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
          identity.context.correlationId,
        );
      }

      if (!isApplicationRepresentation(result.value)) {
        throw new Error("expected ApplicationRepresentation");
      }

      reply.header("Operation-Id", result.operationId);
      reply.header("Location", `/v1/applications/${result.value.id}`);
      reply.header(
        "ETag",
        buildApplicationEtag({
          applicationId: result.value.id,
          version: result.value.version,
        }),
      );
      return reply.code(201).send(result.value);
    },
  );

  server.get(
    "/v1/applications/:applicationId",
    {
      schema: {
        params: getApplicationRouteContract.params,
        response: getApplicationRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);
      const params = request.params as ApplicationIdParams;
      const result = await deps.application.query(
        { type: "getApplication", applicationId: params.applicationId },
        identity.context,
      );

      if (result.outcome === "rejected") {
        const status =
          result.code === "application_not_found"
            ? 404
            : result.code === "operation_not_allowed"
              ? 403
              : 400;
        return sendProblem(
          reply,
          createProblemDetails({
            type: `https://httpstatuses.com/${String(status)}`,
            title:
              status === 404
                ? "Not Found"
                : status === 403
                  ? "Forbidden"
                  : "Bad Request",
            status,
            detail:
              status === 404
                ? "The Application was not found."
                : status === 403
                  ? "The Actor is not allowed to perform this operation."
                  : "The query could not be completed.",
            instance: request.url,
            code: result.code,
            correlationId: identity.context.correlationId,
          }),
        );
      }

      if (!isApplicationDetailRepresentation(result.value)) {
        throw new Error("expected Application detail representation");
      }

      reply.header(
        "ETag",
        buildApplicationEtag({
          applicationId: result.value.id,
          version: result.value.version,
        }),
      );
      return result.value;
    },
  );

  server.post(
    "/v1/applications/:applicationId/move",
    {
      schema: {
        params: moveApplicationRouteContract.params,
        body: moveApplicationRouteContract.body,
        response: moveApplicationRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const idempotencyKey = headerValue(request.headers["idempotency-key"]);
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return sendProblem(
          reply,
          createProblemDetails({
            type: "https://httpstatuses.com/400",
            title: "Bad Request",
            status: 400,
            detail: "Idempotency-Key is required.",
            instance: request.url,
            code: "idempotency_key_required",
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const ifMatch = parseApplicationIfMatch(
        headerValue(request.headers["if-match"]),
      );
      if (!ifMatch.ok) {
        const status = ifMatch.code === "if_match_required" ? 428 : 400;
        return sendProblem(
          reply,
          createProblemDetails({
            type: `https://httpstatuses.com/${String(status)}`,
            title:
              status === 428 ? "Precondition Required" : "Bad Request",
            status,
            detail:
              status === 428
                ? "If-Match is required."
                : "If-Match is invalid.",
            instance: request.url,
            code: ifMatch.code,
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const params = request.params as ApplicationIdParams;
      if (ifMatch.applicationId !== params.applicationId) {
        return sendProblem(
          reply,
          createProblemDetails({
            type: "https://httpstatuses.com/400",
            title: "Bad Request",
            status: 400,
            detail: "If-Match does not refer to this Application.",
            instance: request.url,
            code: "invalid_if_match",
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const body = request.body as MoveApplicationBody;
      const result = await deps.application.execute(
        {
          type: "moveApplication",
          applicationId: params.applicationId,
          expectedVersion: ifMatch.version,
          stageId: body.stageId,
          justification: body.justification,
          ...(body.citedEvaluationIds === undefined
            ? {}
            : { citedEvaluationIds: body.citedEvaluationIds }),
        },
        {
          ...identity.context,
          idempotency: {
            key: idempotencyKey,
            fingerprint: buildIdempotencyFingerprint({
              method: "POST",
              path: `/v1/applications/${params.applicationId}/move`,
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
          identity.context.correlationId,
        );
      }

      if (!isMoveApplicationRepresentation(result.value)) {
        throw new Error("expected MoveApplicationRepresentation");
      }

      reply.header("Operation-Id", result.operationId);
      reply.header(
        "ETag",
        buildApplicationEtag({
          applicationId: result.value.application.id,
          version: result.value.application.version,
        }),
      );
      return reply.code(200).send(result.value);
    },
  );

  server.post(
    "/v1/applications/:applicationId/hire",
    {
      schema: {
        params: hireApplicationRouteContract.params,
        body: hireApplicationRouteContract.body,
        response: hireApplicationRouteContract.response,
      },
    },
    async (request, reply) => {
      const body = request.body as HireApplicationBody;
      return handleApplicationStatusChange(request, reply, deps, {
        pathSuffix: "hire",
        toCommand: (applicationId, expectedVersion) => ({
          type: "hireApplication" as const,
          applicationId,
          expectedVersion,
          justification: body.justification,
          ...(body.citedEvaluationIds === undefined
            ? {}
            : { citedEvaluationIds: body.citedEvaluationIds }),
        }),
        body,
      });
    },
  );

  server.post(
    "/v1/applications/:applicationId/reject",
    {
      schema: {
        params: rejectApplicationRouteContract.params,
        body: rejectApplicationRouteContract.body,
        response: rejectApplicationRouteContract.response,
      },
    },
    async (request, reply) => {
      const body = request.body as RejectApplicationBody;
      return handleApplicationStatusChange(request, reply, deps, {
        pathSuffix: "reject",
        toCommand: (applicationId, expectedVersion) => ({
          type: "rejectApplication" as const,
          applicationId,
          expectedVersion,
          justification: body.justification,
          ...(body.citedEvaluationIds === undefined
            ? {}
            : { citedEvaluationIds: body.citedEvaluationIds }),
        }),
        body,
      });
    },
  );

  server.post(
    "/v1/applications/:applicationId/withdraw",
    {
      schema: {
        params: withdrawApplicationRouteContract.params,
        body: withdrawApplicationRouteContract.body,
        response: withdrawApplicationRouteContract.response,
      },
    },
    async (request, reply) => {
      const body = request.body as WithdrawApplicationBody;
      return handleApplicationStatusChange(request, reply, deps, {
        pathSuffix: "withdraw",
        toCommand: (applicationId, expectedVersion) => ({
          type: "withdrawApplication" as const,
          applicationId,
          expectedVersion,
          ...(body.justification === undefined
            ? {}
            : { justification: body.justification }),
          ...(body.citedEvaluationIds === undefined
            ? {}
            : { citedEvaluationIds: body.citedEvaluationIds }),
        }),
        body,
      });
    },
  );

  server.post(
    "/v1/applications/:applicationId/reopen",
    {
      schema: {
        params: reopenApplicationRouteContract.params,
        body: reopenApplicationRouteContract.body,
        response: reopenApplicationRouteContract.response,
      },
    },
    async (request, reply) => {
      const body = request.body as ReopenApplicationBody;
      return handleApplicationStatusChange(request, reply, deps, {
        pathSuffix: "reopen",
        toCommand: (applicationId, expectedVersion) => ({
          type: "reopenApplication" as const,
          applicationId,
          expectedVersion,
          justification: body.justification,
          ...(body.citedEvaluationIds === undefined
            ? {}
            : { citedEvaluationIds: body.citedEvaluationIds }),
        }),
        body,
      });
    },
  );

  server.post(
    "/v1/applications/:applicationId/evaluations",
    {
      schema: {
        params: submitEvaluationRouteContract.params,
        body: submitEvaluationRouteContract.body,
        response: submitEvaluationRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const idempotencyKey = headerValue(request.headers["idempotency-key"]);
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return sendProblem(
          reply,
          createProblemDetails({
            type: "https://httpstatuses.com/400",
            title: "Bad Request",
            status: 400,
            detail: "Idempotency-Key is required.",
            instance: request.url,
            code: "idempotency_key_required",
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const ifMatch = parseApplicationIfMatch(
        headerValue(request.headers["if-match"]),
      );
      if (!ifMatch.ok) {
        const status = ifMatch.code === "if_match_required" ? 428 : 400;
        return sendProblem(
          reply,
          createProblemDetails({
            type: `https://httpstatuses.com/${String(status)}`,
            title: status === 428 ? "Precondition Required" : "Bad Request",
            status,
            detail:
              status === 428 ? "If-Match is required." : "If-Match is invalid.",
            instance: request.url,
            code: ifMatch.code,
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const params = request.params as ApplicationIdParams;
      if (ifMatch.applicationId !== params.applicationId) {
        return sendProblem(
          reply,
          createProblemDetails({
            type: "https://httpstatuses.com/400",
            title: "Bad Request",
            status: 400,
            detail: "If-Match does not refer to this Application.",
            instance: request.url,
            code: "invalid_if_match",
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const body = request.body as SubmitEvaluationBody;
      const result = await deps.application.execute(
        {
          type: "submitEvaluation",
          applicationId: params.applicationId,
          expectedVersion: ifMatch.version,
          recommendation: body.recommendation,
          responses: body.responses,
          ...(body.supersedesEvaluationId === undefined
            ? {}
            : { supersedesEvaluationId: body.supersedesEvaluationId }),
        },
        {
          ...identity.context,
          idempotency: {
            key: idempotencyKey,
            fingerprint: buildIdempotencyFingerprint({
              method: "POST",
              path: `/v1/applications/${params.applicationId}/evaluations`,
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
          identity.context.correlationId,
        );
      }

      if (!isEvaluationRepresentation(result.value)) {
        throw new Error("expected EvaluationRepresentation");
      }

      reply.header("Operation-Id", result.operationId);
      reply.header(
        "Location",
        `/v1/applications/${params.applicationId}/evaluations/${result.value.id}`,
      );
      reply.header(
        "ETag",
        buildApplicationEtag({
          applicationId: result.value.application.id,
          version: result.value.application.version,
        }),
      );
      return reply.code(201).send(result.value);
    },
  );

  server.post(
    "/v1/applications/:applicationId/interviews",
    {
      schema: {
        params: recordInterviewRouteContract.params,
        body: recordInterviewRouteContract.body,
        response: recordInterviewRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const idempotencyKey = headerValue(request.headers["idempotency-key"]);
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return sendProblem(
          reply,
          createProblemDetails({
            type: "https://httpstatuses.com/400",
            title: "Bad Request",
            status: 400,
            detail: "Idempotency-Key is required.",
            instance: request.url,
            code: "idempotency_key_required",
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const ifMatch = parseApplicationIfMatch(
        headerValue(request.headers["if-match"]),
      );
      if (!ifMatch.ok) {
        const status = ifMatch.code === "if_match_required" ? 428 : 400;
        return sendProblem(
          reply,
          createProblemDetails({
            type: `https://httpstatuses.com/${String(status)}`,
            title: status === 428 ? "Precondition Required" : "Bad Request",
            status,
            detail:
              status === 428 ? "If-Match is required." : "If-Match is invalid.",
            instance: request.url,
            code: ifMatch.code,
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const params = request.params as ApplicationIdParams;
      if (ifMatch.applicationId !== params.applicationId) {
        return sendProblem(
          reply,
          createProblemDetails({
            type: "https://httpstatuses.com/400",
            title: "Bad Request",
            status: 400,
            detail: "If-Match does not refer to this Application.",
            instance: request.url,
            code: "invalid_if_match",
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const body = request.body as RecordInterviewBody;
      const result = await deps.application.execute(
        {
          type: "recordInterview",
          applicationId: params.applicationId,
          expectedVersion: ifMatch.version,
          stageId: body.stageId,
          summary: body.summary,
          occurredAt: body.occurredAt,
          participants: body.participants,
        },
        {
          ...identity.context,
          idempotency: {
            key: idempotencyKey,
            fingerprint: buildIdempotencyFingerprint({
              method: "POST",
              path: `/v1/applications/${params.applicationId}/interviews`,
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
          identity.context.correlationId,
        );
      }

      if (!isInterviewRepresentation(result.value)) {
        throw new Error("expected InterviewRepresentation");
      }

      reply.header("Operation-Id", result.operationId);
      reply.header(
        "Location",
        `/v1/applications/${params.applicationId}/interviews/${result.value.id}`,
      );
      reply.header(
        "ETag",
        buildApplicationEtag({
          applicationId: result.value.application.id,
          version: result.value.application.version,
        }),
      );
      return reply.code(201).send(result.value);
    },
  );

  server.post(
    "/v1/applications/:applicationId/notes",
    {
      schema: {
        params: addApplicationNoteRouteContract.params,
        body: addApplicationNoteRouteContract.body,
        response: addApplicationNoteRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const idempotencyKey = headerValue(request.headers["idempotency-key"]);
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return sendProblem(
          reply,
          createProblemDetails({
            type: "https://httpstatuses.com/400",
            title: "Bad Request",
            status: 400,
            detail: "Idempotency-Key is required.",
            instance: request.url,
            code: "idempotency_key_required",
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const ifMatch = parseApplicationIfMatch(
        headerValue(request.headers["if-match"]),
      );
      if (!ifMatch.ok) {
        const status = ifMatch.code === "if_match_required" ? 428 : 400;
        return sendProblem(
          reply,
          createProblemDetails({
            type: `https://httpstatuses.com/${String(status)}`,
            title: status === 428 ? "Precondition Required" : "Bad Request",
            status,
            detail:
              status === 428 ? "If-Match is required." : "If-Match is invalid.",
            instance: request.url,
            code: ifMatch.code,
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const params = request.params as ApplicationIdParams;
      if (ifMatch.applicationId !== params.applicationId) {
        return sendProblem(
          reply,
          createProblemDetails({
            type: "https://httpstatuses.com/400",
            title: "Bad Request",
            status: 400,
            detail: "If-Match does not refer to this Application.",
            instance: request.url,
            code: "invalid_if_match",
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const body = request.body as AddApplicationNoteBody;
      const result = await deps.application.execute(
        {
          type: "addApplicationNote",
          applicationId: params.applicationId,
          expectedVersion: ifMatch.version,
          ...(body.stageId === undefined ? {} : { stageId: body.stageId }),
          text: body.text,
        },
        {
          ...identity.context,
          idempotency: {
            key: idempotencyKey,
            fingerprint: buildIdempotencyFingerprint({
              method: "POST",
              path: `/v1/applications/${params.applicationId}/notes`,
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
          identity.context.correlationId,
        );
      }

      if (!isApplicationNoteRepresentation(result.value)) {
        throw new Error("expected ApplicationNoteRepresentation");
      }

      reply.header("Operation-Id", result.operationId);
      reply.header(
        "Location",
        `/v1/applications/${params.applicationId}/notes/${result.value.id}`,
      );
      reply.header(
        "ETag",
        buildApplicationEtag({
          applicationId: result.value.application.id,
          version: result.value.application.version,
        }),
      );
      return reply.code(201).send(result.value);
    },
  );

  server.get(
    "/v1/candidates/:candidateId",
    {
      schema: {
        params: getCandidateRouteContract.params,
        response: getCandidateRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const params = request.params as CandidateIdParams;
      const result = await deps.application.query(
        { type: "getCandidate", candidateId: params.candidateId },
        identity.context,
      );

      if (result.outcome === "rejected") {
        const status =
          result.code === "operation_not_allowed"
            ? 403
            : result.code === "candidate_not_found"
              ? 404
              : 400;
        return sendProblem(
          reply,
          createProblemDetails({
            type: `https://httpstatuses.com/${String(status)}`,
            title:
              status === 403
                ? "Forbidden"
                : status === 404
                  ? "Not Found"
                  : "Bad Request",
            status,
            detail: "The query could not be completed.",
            instance: request.url,
            code: result.code,
            correlationId: identity.context.correlationId,
          }),
        );
      }

      if (!("version" in result.value) || !("email" in result.value)) {
        throw new Error("expected Candidate representation");
      }

      reply.header(
        "ETag",
        buildCandidateEtag({
          candidateId: result.value.id,
          version: result.value.version,
        }),
      );
      return result.value;
    },
  );

  server.patch(
    "/v1/candidates/:candidateId",
    {
      schema: {
        params: updateCandidateRouteContract.params,
        body: updateCandidateRouteContract.body,
        response: updateCandidateRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleCandidateMutation(request, reply, deps);
    },
  );

  server.get(
    "/v1/jobs",
    {
      schema: {
        querystring: listJobsRouteContract.querystring,
        response: listJobsRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const query = request.query as ListJobsQuerystring;
      const result = await deps.application.query(
        {
          type: "listJobs",
          ...(query.status === undefined ? {} : { status: query.status }),
          ...(query.limit === undefined
            ? {}
            : { limit: Number(query.limit) }),
          ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
        },
        identity.context,
      );

      if (result.outcome === "rejected") {
        const status =
          result.code === "operation_not_allowed" ? 403 : 400;
        return sendProblem(
          reply,
          createProblemDetails({
            type: `https://httpstatuses.com/${String(status)}`,
            title: status === 403 ? "Forbidden" : "Bad Request",
            status,
            detail:
              status === 403
                ? "The Actor is not allowed to perform this operation."
                : "The query could not be completed.",
            instance: request.url,
            code: result.code,
            correlationId: identity.context.correlationId,
          }),
        );
      }

      return result.value;
    },
  );

  server.post(
    "/v1/jobs",
    {
      schema: {
        body: createJobRouteContract.body,
        response: createJobRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const idempotencyKey = headerValue(request.headers["idempotency-key"]);
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return sendProblem(
          reply,
          createProblemDetails({
            type: "https://httpstatuses.com/400",
            title: "Bad Request",
            status: 400,
            detail: "Idempotency-Key is required.",
            instance: request.url,
            code: "idempotency_key_required",
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const body = request.body as CreateJobBody;
      const result = await deps.application.execute(
        {
          type: "createJob",
          title: body.title,
        },
        {
          ...identity.context,
          idempotency: {
            key: idempotencyKey,
            fingerprint: buildIdempotencyFingerprint({
              method: "POST",
              path: "/v1/jobs",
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
          identity.context.correlationId,
        );
      }

      reply.header("Operation-Id", result.operationId);
      reply.header("Location", `/v1/jobs/${result.value.id}`);
      reply.header(
        "ETag",
        buildJobEtag({
          jobId: result.value.id,
          version: result.value.version,
        }),
      );
      return reply.code(201).send(result.value);
    },
  );

  server.get(
    "/v1/jobs/:jobId",
    {
      schema: {
        params: getJobRouteContract.params,
        response: getJobRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);
      const params = request.params as JobIdParams;
      const result = await deps.application.query(
        { type: "getJob", jobId: params.jobId },
        identity.context,
      );

      if (result.outcome === "rejected") {
        const status = result.code === "job_not_found" ? 404 : 403;
        return sendProblem(
          reply,
          createProblemDetails({
            type: `https://httpstatuses.com/${String(status)}`,
            title: status === 404 ? "Not Found" : "Forbidden",
            status,
            detail:
              status === 404
                ? "The Job was not found."
                : "The Actor is not allowed to perform this operation.",
            instance: request.url,
            code: result.code,
            correlationId: identity.context.correlationId,
          }),
        );
      }

      if (!("hiringProcess" in result.value)) {
        throw new Error("expected Job detail representation");
      }

      reply.header(
        "ETag",
        buildJobEtag({
          jobId: result.value.id,
          version: result.value.version,
        }),
      );
      return result.value;
    },
  );

  server.patch(
    "/v1/jobs/:jobId",
    {
      schema: {
        params: updateJobDetailsRouteContract.params,
        body: updateJobDetailsRouteContract.body,
        response: updateJobDetailsRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobMutation(request, reply, deps, {
        method: "PATCH",
        pathSuffix: null,
        emptyBody: false,
        toCommand: (jobId, expectedVersion, body) => {
          const patch = body as UpdateJobDetailsBody;
          return {
            type: "updateJobDetails" as const,
            jobId,
            expectedVersion,
            ...(patch.title === undefined ? {} : { title: patch.title }),
            ...(patch.description === undefined
              ? {}
              : { description: patch.description }),
          };
        },
      });
    },
  );

  server.post(
    "/v1/jobs/:jobId/open",
    {
      schema: {
        params: jobStatusTransitionRouteContract.params,
        body: jobStatusTransitionRouteContract.body,
        response: jobStatusTransitionRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobMutation(request, reply, deps, {
        method: "POST",
        pathSuffix: "open",
        emptyBody: true,
        toCommand: (jobId, expectedVersion) => ({
          type: "openJob" as const,
          jobId,
          expectedVersion,
        }),
      });
    },
  );

  server.post(
    "/v1/jobs/:jobId/close",
    {
      schema: {
        params: jobStatusTransitionRouteContract.params,
        body: jobStatusTransitionRouteContract.body,
        response: jobStatusTransitionRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobMutation(request, reply, deps, {
        method: "POST",
        pathSuffix: "close",
        emptyBody: true,
        toCommand: (jobId, expectedVersion) => ({
          type: "closeJob" as const,
          jobId,
          expectedVersion,
        }),
      });
    },
  );

  server.post(
    "/v1/jobs/:jobId/reopen",
    {
      schema: {
        params: jobStatusTransitionRouteContract.params,
        body: jobStatusTransitionRouteContract.body,
        response: jobStatusTransitionRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobMutation(request, reply, deps, {
        method: "POST",
        pathSuffix: "reopen",
        emptyBody: true,
        toCommand: (jobId, expectedVersion) => ({
          type: "reopenJob" as const,
          jobId,
          expectedVersion,
        }),
      });
    },
  );

  server.put(
    "/v1/jobs/:jobId/hiring-process",
    {
      schema: {
        params: reconfigureHiringProcessRouteContract.params,
        body: reconfigureHiringProcessRouteContract.body,
        response: reconfigureHiringProcessRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "hiring-process",
        emptyBody: false,
        toCommand: (jobId, expectedVersion, body) => ({
          type: "reconfigureHiringProcess" as const,
          jobId,
          expectedVersion,
          stages: (body as ReconfigureHiringProcessBody).stages,
        }),
      });
    },
  );

  server.put(
    "/v1/jobs/:jobId/evaluation-rubric",
    {
      schema: {
        params: reconfigureEvaluationRubricRouteContract.params,
        body: reconfigureEvaluationRubricRouteContract.body,
        response: reconfigureEvaluationRubricRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "evaluation-rubric",
        emptyBody: false,
        toCommand: (jobId, expectedVersion, body) => ({
          type: "reconfigureEvaluationRubric" as const,
          jobId,
          expectedVersion,
          stages: (body as ReconfigureEvaluationRubricBody).stages,
        }),
      });
    },
  );

  server.put(
    "/v1/jobs/:jobId/basics",
    {
      schema: {
        params: updateJobBasicsRouteContract.params,
        body: updateJobBasicsRouteContract.body,
        response: updateJobBasicsRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "basics",
        emptyBody: false,
        toCommand: (jobId, expectedVersion, body) => {
          const section = body as UpdateJobBasicsBody;
          return {
            type: "updateJobBasics" as const,
            jobId,
            expectedVersion,
            title: section.title,
            department: section.department,
            employmentType: section.employmentType,
            seniority: section.seniority,
            headcount: section.headcount,
          };
        },
      });
    },
  );

  server.put(
    "/v1/jobs/:jobId/role-details",
    {
      schema: {
        params: updateJobRoleDetailsRouteContract.params,
        body: updateJobRoleDetailsRouteContract.body,
        response: updateJobRoleDetailsRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "role-details",
        emptyBody: false,
        toCommand: (jobId, expectedVersion, body) => {
          const section = body as UpdateJobRoleDetailsBody;
          return {
            type: "updateJobRoleDetails" as const,
            jobId,
            expectedVersion,
            description: section.description,
            responsibilities: section.responsibilities,
            requirements: section.requirements,
            ...(section.niceToHaves === undefined
              ? {}
              : { niceToHaves: section.niceToHaves }),
          };
        },
      });
    },
  );

  server.put(
    "/v1/jobs/:jobId/location-work-mode",
    {
      schema: {
        params: updateJobLocationWorkModeRouteContract.params,
        body: updateJobLocationWorkModeRouteContract.body,
        response: updateJobLocationWorkModeRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "location-work-mode",
        emptyBody: false,
        toCommand: (jobId, expectedVersion, body) => {
          const section = body as UpdateJobLocationWorkModeBody;
          return {
            type: "updateJobLocationWorkMode" as const,
            jobId,
            expectedVersion,
            workMode: section.workMode,
            ...(section.location === undefined
              ? {}
              : { location: section.location }),
            ...(section.timezone === undefined
              ? {}
              : { timezone: section.timezone }),
          };
        },
      });
    },
  );

  server.put(
    "/v1/jobs/:jobId/compensation",
    {
      schema: {
        params: updateJobCompensationRouteContract.params,
        body: updateJobCompensationRouteContract.body,
        response: updateJobCompensationRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "compensation",
        emptyBody: false,
        toCommand: (jobId, expectedVersion, body) => {
          const section = body as UpdateJobCompensationBody;
          return {
            type: "updateJobCompensation" as const,
            jobId,
            expectedVersion,
            currency: section.currency,
            salaryMin: section.salaryMin,
            salaryMax: section.salaryMax,
            payPeriod: section.payPeriod,
            ...(section.benefitsSummary === undefined
              ? {}
              : { benefitsSummary: section.benefitsSummary }),
          };
        },
      });
    },
  );

  server.put(
    "/v1/jobs/:jobId/requisition",
    {
      schema: {
        params: updateJobRequisitionRouteContract.params,
        body: updateJobRequisitionRouteContract.body,
        response: updateJobRequisitionRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "requisition",
        emptyBody: false,
        toCommand: (jobId, expectedVersion, body) => {
          const section = body as UpdateJobRequisitionBody;
          return {
            type: "updateJobRequisition" as const,
            jobId,
            expectedVersion,
            businessJustification: section.businessJustification,
            targetHireDate: section.targetHireDate,
            costCenter: section.costCenter,
          };
        },
      });
    },
  );

  server.put(
    "/v1/jobs/:jobId/hiring-team",
    {
      schema: {
        params: updateJobHiringTeamRouteContract.params,
        body: updateJobHiringTeamRouteContract.body,
        response: updateJobHiringTeamRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "hiring-team",
        emptyBody: false,
        toCommand: (jobId, expectedVersion, body) => {
          const section = body as UpdateJobHiringTeamBody;
          return {
            type: "updateJobHiringTeam" as const,
            jobId,
            expectedVersion,
            hiringManagerName: section.hiringManagerName,
            ...(section.backupRecruiterNote === undefined
              ? {}
              : { backupRecruiterNote: section.backupRecruiterNote }),
          };
        },
      });
    },
  );

  server.put(
    "/v1/jobs/:jobId/candidate-form",
    {
      schema: {
        params: updateJobCandidateFormRouteContract.params,
        body: updateJobCandidateFormRouteContract.body,
        response: updateJobCandidateFormRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "candidate-form",
        emptyBody: false,
        toCommand: (jobId, expectedVersion, body) => {
          const section = body as UpdateJobCandidateFormBody;
          return {
            type: "updateJobCandidateForm" as const,
            jobId,
            expectedVersion,
            screeningQuestions: section.screeningQuestions,
          };
        },
      });
    },
  );

  server.get(
    "/v1/job-templates",
    {
      schema: {
        querystring: listJobTemplatesRouteContract.querystring,
        response: listJobTemplatesRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const query = request.query as ListJobTemplatesQuerystring;
      const result = await deps.application.query(
        {
          type: "listJobTemplates",
          ...(query.limit === undefined
            ? {}
            : { limit: Number(query.limit) }),
          ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
        },
        identity.context,
      );

      if (result.outcome === "rejected") {
        const status =
          result.code === "operation_not_allowed" ? 403 : 400;
        return sendProblem(
          reply,
          createProblemDetails({
            type: `https://httpstatuses.com/${String(status)}`,
            title: status === 403 ? "Forbidden" : "Bad Request",
            status,
            detail:
              status === 403
                ? "The Actor is not allowed to perform this operation."
                : "The query could not be completed.",
            instance: request.url,
            code: result.code,
            correlationId: identity.context.correlationId,
          }),
        );
      }

      return result.value;
    },
  );

  server.post(
    "/v1/job-templates",
    {
      schema: {
        body: createJobTemplateRouteContract.body,
        response: createJobTemplateRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const idempotencyKey = headerValue(request.headers["idempotency-key"]);
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return sendProblem(
          reply,
          createProblemDetails({
            type: "https://httpstatuses.com/400",
            title: "Bad Request",
            status: 400,
            detail: "Idempotency-Key is required.",
            instance: request.url,
            code: "idempotency_key_required",
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const body = request.body as CreateJobTemplateBody;
      const result = await deps.application.execute(
        {
          type: "createJobTemplate",
          name: body.name,
        },
        {
          ...identity.context,
          idempotency: {
            key: idempotencyKey,
            fingerprint: buildIdempotencyFingerprint({
              method: "POST",
              path: "/v1/job-templates",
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
          identity.context.correlationId,
        );
      }

      reply.header("Operation-Id", result.operationId);
      reply.header("Location", `/v1/job-templates/${result.value.id}`);
      reply.header(
        "ETag",
        buildJobTemplateEtag({
          templateId: result.value.id,
          version: result.value.version,
        }),
      );
      return reply.code(201).send(result.value);
    },
  );

  server.get(
    "/v1/job-templates/:templateId",
    {
      schema: {
        params: getJobTemplateRouteContract.params,
        response: getJobTemplateRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);
      const params = request.params as JobTemplateIdParams;
      const result = await deps.application.query(
        { type: "getJobTemplate", templateId: params.templateId },
        identity.context,
      );

      if (result.outcome === "rejected") {
        const status =
          result.code === "job_template_not_found" ? 404 : 403;
        return sendProblem(
          reply,
          createProblemDetails({
            type: `https://httpstatuses.com/${String(status)}`,
            title: status === 404 ? "Not Found" : "Forbidden",
            status,
            detail:
              status === 404
                ? "The Job Template was not found."
                : "The Actor is not allowed to perform this operation.",
            instance: request.url,
            code: result.code,
            correlationId: identity.context.correlationId,
          }),
        );
      }

      if (!("hiringProcess" in result.value) || !("name" in result.value)) {
        throw new Error("expected Job Template representation");
      }

      reply.header(
        "ETag",
        buildJobTemplateEtag({
          templateId: result.value.id,
          version: result.value.version,
        }),
      );
      return result.value;
    },
  );

  server.post(
    "/v1/job-templates/from-job",
    {
      schema: {
        body: createJobTemplateFromJobRouteContract.body,
        response: createJobTemplateFromJobRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const idempotencyKey = headerValue(request.headers["idempotency-key"]);
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return sendProblem(
          reply,
          createProblemDetails({
            type: "https://httpstatuses.com/400",
            title: "Bad Request",
            status: 400,
            detail: "Idempotency-Key is required.",
            instance: request.url,
            code: "idempotency_key_required",
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const body = request.body as CreateJobTemplateFromJobBody;
      const result = await deps.application.execute(
        {
          type: "createJobTemplateFromJob",
          jobId: body.jobId,
          ...(body.name === undefined ? {} : { name: body.name }),
        },
        {
          ...identity.context,
          idempotency: {
            key: idempotencyKey,
            fingerprint: buildIdempotencyFingerprint({
              method: "POST",
              path: "/v1/job-templates/from-job",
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
          identity.context.correlationId,
        );
      }

      reply.header("Operation-Id", result.operationId);
      reply.header("Location", `/v1/job-templates/${result.value.id}`);
      reply.header(
        "ETag",
        buildJobTemplateEtag({
          templateId: result.value.id,
          version: result.value.version,
        }),
      );
      return reply.code(201).send(result.value);
    },
  );

  server.post(
    "/v1/jobs/from-template",
    {
      schema: {
        body: createJobFromTemplateRouteContract.body,
        response: createJobFromTemplateRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const idempotencyKey = headerValue(request.headers["idempotency-key"]);
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return sendProblem(
          reply,
          createProblemDetails({
            type: "https://httpstatuses.com/400",
            title: "Bad Request",
            status: 400,
            detail: "Idempotency-Key is required.",
            instance: request.url,
            code: "idempotency_key_required",
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const body = request.body as CreateJobFromTemplateBody;
      const result = await deps.application.execute(
        {
          type: "createJobFromTemplate",
          templateId: body.templateId,
          title: body.title,
        },
        {
          ...identity.context,
          idempotency: {
            key: idempotencyKey,
            fingerprint: buildIdempotencyFingerprint({
              method: "POST",
              path: "/v1/jobs/from-template",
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
          identity.context.correlationId,
        );
      }

      reply.header("Operation-Id", result.operationId);
      reply.header("Location", `/v1/jobs/${result.value.id}`);
      reply.header(
        "ETag",
        buildJobEtag({
          jobId: result.value.id,
          version: result.value.version,
        }),
      );
      return reply.code(201).send(result.value);
    },
  );

  server.post(
    "/v1/jobs/:jobId/duplicate",
    {
      schema: {
        params: duplicateJobRouteContract.params,
        body: duplicateJobRouteContract.body,
        response: duplicateJobRouteContract.response,
      },
    },
    async (request, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      reply.header("Correlation-Id", identity.context.correlationId);

      const idempotencyKey = headerValue(request.headers["idempotency-key"]);
      if (idempotencyKey === undefined || idempotencyKey.length === 0) {
        return sendProblem(
          reply,
          createProblemDetails({
            type: "https://httpstatuses.com/400",
            title: "Bad Request",
            status: 400,
            detail: "Idempotency-Key is required.",
            instance: request.url,
            code: "idempotency_key_required",
            correlationId: identity.context.correlationId,
          }),
        );
      }

      const params = request.params as JobIdParams;
      const body = request.body as DuplicateJobBody;
      const result = await deps.application.execute(
        {
          type: "duplicateJob",
          jobId: params.jobId,
          title: body.title,
        },
        {
          ...identity.context,
          idempotency: {
            key: idempotencyKey,
            fingerprint: buildIdempotencyFingerprint({
              method: "POST",
              path: `/v1/jobs/${params.jobId}/duplicate`,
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
          identity.context.correlationId,
        );
      }

      reply.header("Operation-Id", result.operationId);
      reply.header("Location", `/v1/jobs/${result.value.id}`);
      reply.header(
        "ETag",
        buildJobEtag({
          jobId: result.value.id,
          version: result.value.version,
        }),
      );
      return reply.code(201).send(result.value);
    },
  );

  server.put(
    "/v1/job-templates/:templateId/basics",
    {
      schema: {
        params: updateJobTemplateBasicsRouteContract.params,
        body: updateJobTemplateBasicsRouteContract.body,
        response: updateJobTemplateBasicsRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobTemplateMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "basics",
        toCommand: (templateId, expectedVersion, body) => {
          const section = body as UpdateJobBasicsBody;
          return {
            type: "updateJobTemplateBasics" as const,
            templateId,
            expectedVersion,
            title: section.title,
            department: section.department,
            employmentType: section.employmentType,
            seniority: section.seniority,
            headcount: section.headcount,
          };
        },
      });
    },
  );

  server.put(
    "/v1/job-templates/:templateId/role-details",
    {
      schema: {
        params: updateJobTemplateRoleDetailsRouteContract.params,
        body: updateJobTemplateRoleDetailsRouteContract.body,
        response: updateJobTemplateRoleDetailsRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobTemplateMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "role-details",
        toCommand: (templateId, expectedVersion, body) => {
          const section = body as UpdateJobRoleDetailsBody;
          return {
            type: "updateJobTemplateRoleDetails" as const,
            templateId,
            expectedVersion,
            description: section.description,
            responsibilities: section.responsibilities,
            requirements: section.requirements,
            ...(section.niceToHaves === undefined
              ? {}
              : { niceToHaves: section.niceToHaves }),
          };
        },
      });
    },
  );

  server.put(
    "/v1/job-templates/:templateId/location-work-mode",
    {
      schema: {
        params: updateJobTemplateLocationWorkModeRouteContract.params,
        body: updateJobTemplateLocationWorkModeRouteContract.body,
        response: updateJobTemplateLocationWorkModeRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobTemplateMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "location-work-mode",
        toCommand: (templateId, expectedVersion, body) => {
          const section = body as UpdateJobLocationWorkModeBody;
          return {
            type: "updateJobTemplateLocationWorkMode" as const,
            templateId,
            expectedVersion,
            workMode: section.workMode,
            ...(section.location === undefined
              ? {}
              : { location: section.location }),
            ...(section.timezone === undefined
              ? {}
              : { timezone: section.timezone }),
          };
        },
      });
    },
  );

  server.put(
    "/v1/job-templates/:templateId/compensation",
    {
      schema: {
        params: updateJobTemplateCompensationRouteContract.params,
        body: updateJobTemplateCompensationRouteContract.body,
        response: updateJobTemplateCompensationRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobTemplateMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "compensation",
        toCommand: (templateId, expectedVersion, body) => {
          const section = body as UpdateJobCompensationBody;
          return {
            type: "updateJobTemplateCompensation" as const,
            templateId,
            expectedVersion,
            currency: section.currency,
            salaryMin: section.salaryMin,
            salaryMax: section.salaryMax,
            payPeriod: section.payPeriod,
            ...(section.benefitsSummary === undefined
              ? {}
              : { benefitsSummary: section.benefitsSummary }),
          };
        },
      });
    },
  );

  server.put(
    "/v1/job-templates/:templateId/requisition",
    {
      schema: {
        params: updateJobTemplateRequisitionRouteContract.params,
        body: updateJobTemplateRequisitionRouteContract.body,
        response: updateJobTemplateRequisitionRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobTemplateMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "requisition",
        toCommand: (templateId, expectedVersion, body) => {
          const section = body as UpdateJobRequisitionBody;
          return {
            type: "updateJobTemplateRequisition" as const,
            templateId,
            expectedVersion,
            businessJustification: section.businessJustification,
            targetHireDate: section.targetHireDate,
            costCenter: section.costCenter,
          };
        },
      });
    },
  );

  server.put(
    "/v1/job-templates/:templateId/hiring-team",
    {
      schema: {
        params: updateJobTemplateHiringTeamRouteContract.params,
        body: updateJobTemplateHiringTeamRouteContract.body,
        response: updateJobTemplateHiringTeamRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobTemplateMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "hiring-team",
        toCommand: (templateId, expectedVersion, body) => {
          const section = body as UpdateJobHiringTeamBody;
          return {
            type: "updateJobTemplateHiringTeam" as const,
            templateId,
            expectedVersion,
            hiringManagerName: section.hiringManagerName,
            ...(section.backupRecruiterNote === undefined
              ? {}
              : { backupRecruiterNote: section.backupRecruiterNote }),
          };
        },
      });
    },
  );

  server.put(
    "/v1/job-templates/:templateId/candidate-form",
    {
      schema: {
        params: updateJobTemplateCandidateFormRouteContract.params,
        body: updateJobTemplateCandidateFormRouteContract.body,
        response: updateJobTemplateCandidateFormRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobTemplateMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "candidate-form",
        toCommand: (templateId, expectedVersion, body) => {
          const section = body as UpdateJobCandidateFormBody;
          return {
            type: "updateJobTemplateCandidateForm" as const,
            templateId,
            expectedVersion,
            screeningQuestions: section.screeningQuestions,
          };
        },
      });
    },
  );

  server.put(
    "/v1/job-templates/:templateId/hiring-process",
    {
      schema: {
        params: reconfigureJobTemplateHiringProcessRouteContract.params,
        body: reconfigureJobTemplateHiringProcessRouteContract.body,
        response: reconfigureJobTemplateHiringProcessRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobTemplateMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "hiring-process",
        toCommand: (templateId, expectedVersion, body) => ({
          type: "reconfigureJobTemplateHiringProcess" as const,
          templateId,
          expectedVersion,
          stages: (body as ReconfigureHiringProcessBody).stages,
        }),
      });
    },
  );

  server.put(
    "/v1/job-templates/:templateId/evaluation-rubric",
    {
      schema: {
        params: reconfigureJobTemplateEvaluationRubricRouteContract.params,
        body: reconfigureJobTemplateEvaluationRubricRouteContract.body,
        response: reconfigureJobTemplateEvaluationRubricRouteContract.response,
      },
    },
    async (request, reply) => {
      return handleJobTemplateMutation(request, reply, deps, {
        method: "PUT",
        pathSuffix: "evaluation-rubric",
        toCommand: (templateId, expectedVersion, body) => ({
          type: "reconfigureJobTemplateEvaluationRubric" as const,
          templateId,
          expectedVersion,
          stages: (body as ReconfigureEvaluationRubricBody).stages,
        }),
      });
    },
  );
}

async function handleApplicationStatusChange(
  request: FastifyRequest,
  reply: FastifyReply,
  deps: {
    application: AtsApplication;
    authenticate: (token: string) => Promise<Actor | null>;
    findActorById: (id: string) => Promise<Actor | null>;
    auditOperationExists: (operationId: string) => Promise<boolean>;
  },
  options: {
    pathSuffix: "hire" | "reject" | "withdraw" | "reopen";
    toCommand: (applicationId: string, expectedVersion: number) => Command;
    body: unknown;
  },
) {
  const identity = await resolveIdentity(request, deps);
  if (identity.outcome !== "authenticated") {
    return sendIdentityFailure(reply, request, identity);
  }

  reply.header("Correlation-Id", identity.context.correlationId);

  const idempotencyKey = headerValue(request.headers["idempotency-key"]);
  if (idempotencyKey === undefined || idempotencyKey.length === 0) {
    return sendProblem(
      reply,
      createProblemDetails({
        type: "https://httpstatuses.com/400",
        title: "Bad Request",
        status: 400,
        detail: "Idempotency-Key is required.",
        instance: request.url,
        code: "idempotency_key_required",
        correlationId: identity.context.correlationId,
      }),
    );
  }

  const ifMatch = parseApplicationIfMatch(
    headerValue(request.headers["if-match"]),
  );
  if (!ifMatch.ok) {
    const status = ifMatch.code === "if_match_required" ? 428 : 400;
    return sendProblem(
      reply,
      createProblemDetails({
        type: `https://httpstatuses.com/${String(status)}`,
        title: status === 428 ? "Precondition Required" : "Bad Request",
        status,
        detail:
          status === 428 ? "If-Match is required." : "If-Match is invalid.",
        instance: request.url,
        code: ifMatch.code,
        correlationId: identity.context.correlationId,
      }),
    );
  }

  const params = request.params as ApplicationIdParams;
  if (ifMatch.applicationId !== params.applicationId) {
    return sendProblem(
      reply,
      createProblemDetails({
        type: "https://httpstatuses.com/400",
        title: "Bad Request",
        status: 400,
        detail: "If-Match does not refer to this Application.",
        instance: request.url,
        code: "invalid_if_match",
        correlationId: identity.context.correlationId,
      }),
    );
  }

  const result = await deps.application.execute(
    options.toCommand(params.applicationId, ifMatch.version),
    {
      ...identity.context,
      idempotency: {
        key: idempotencyKey,
        fingerprint: buildIdempotencyFingerprint({
          method: "POST",
          path: `/v1/applications/${params.applicationId}/${options.pathSuffix}`,
          body: options.body,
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
      identity.context.correlationId,
    );
  }

  if (!isApplicationStatusChangeRepresentation(result.value)) {
    throw new Error("expected ApplicationStatusChangeRepresentation");
  }

  reply.header("Operation-Id", result.operationId);
  reply.header(
    "ETag",
    buildApplicationEtag({
      applicationId: result.value.application.id,
      version: result.value.application.version,
    }),
  );
  return reply.code(200).send(result.value);
}

async function handleJobMutation(
  request: FastifyRequest,
  reply: FastifyReply,
  deps: {
    application: AtsApplication;
    authenticate: (token: string) => Promise<Actor | null>;
    findActorById: (id: string) => Promise<Actor | null>;
    auditOperationExists: (operationId: string) => Promise<boolean>;
  },
  options: {
    method: "PATCH" | "POST" | "PUT";
    pathSuffix: string | null;
    emptyBody: boolean;
    toCommand: (
      jobId: string,
      expectedVersion: number,
      body: unknown,
    ) => Command;
  },
) {
  const identity = await resolveIdentity(request, deps);
  if (identity.outcome !== "authenticated") {
    return sendIdentityFailure(reply, request, identity);
  }

  reply.header("Correlation-Id", identity.context.correlationId);

  const idempotencyKey = headerValue(request.headers["idempotency-key"]);
  if (idempotencyKey === undefined || idempotencyKey.length === 0) {
    return sendProblem(
      reply,
      createProblemDetails({
        type: "https://httpstatuses.com/400",
        title: "Bad Request",
        status: 400,
        detail: "Idempotency-Key is required.",
        instance: request.url,
        code: "idempotency_key_required",
        correlationId: identity.context.correlationId,
      }),
    );
  }

  const ifMatch = parseJobIfMatch(headerValue(request.headers["if-match"]));
  if (!ifMatch.ok) {
    const status = ifMatch.code === "if_match_required" ? 428 : 400;
    return sendProblem(
      reply,
      createProblemDetails({
        type: `https://httpstatuses.com/${String(status)}`,
        title:
          status === 428 ? "Precondition Required" : "Bad Request",
        status,
        detail:
          status === 428
            ? "If-Match is required."
            : "If-Match is invalid.",
        instance: request.url,
        code: ifMatch.code,
        correlationId: identity.context.correlationId,
      }),
    );
  }

  const params = request.params as JobIdParams;
  if (ifMatch.jobId !== params.jobId) {
    return sendProblem(
      reply,
      createProblemDetails({
        type: "https://httpstatuses.com/400",
        title: "Bad Request",
        status: 400,
        detail: "If-Match does not refer to this Job.",
        instance: request.url,
        code: "invalid_if_match",
        correlationId: identity.context.correlationId,
      }),
    );
  }

  const body = options.emptyBody ? {} : request.body;
  const path =
    options.pathSuffix === null
      ? `/v1/jobs/${params.jobId}`
      : `/v1/jobs/${params.jobId}/${options.pathSuffix}`;
  const result = await deps.application.execute(
    options.toCommand(params.jobId, ifMatch.version, body),
    {
      ...identity.context,
      idempotency: {
        key: idempotencyKey,
        fingerprint: buildIdempotencyFingerprint({
          method: options.method,
          path,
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
      identity.context.correlationId,
    );
  }

  reply.header("Operation-Id", result.operationId);
  reply.header(
    "ETag",
    buildJobEtag({
      jobId: result.value.id,
      version: result.value.version,
    }),
  );
  return reply.code(200).send(result.value);
}

async function handleJobTemplateMutation(
  request: FastifyRequest,
  reply: FastifyReply,
  deps: {
    application: AtsApplication;
    authenticate: (token: string) => Promise<Actor | null>;
    findActorById: (id: string) => Promise<Actor | null>;
    auditOperationExists: (operationId: string) => Promise<boolean>;
  },
  options: {
    method: "PUT";
    pathSuffix: string;
    toCommand: (
      templateId: string,
      expectedVersion: number,
      body: unknown,
    ) => Command;
  },
) {
  const identity = await resolveIdentity(request, deps);
  if (identity.outcome !== "authenticated") {
    return sendIdentityFailure(reply, request, identity);
  }

  reply.header("Correlation-Id", identity.context.correlationId);

  const idempotencyKey = headerValue(request.headers["idempotency-key"]);
  if (idempotencyKey === undefined || idempotencyKey.length === 0) {
    return sendProblem(
      reply,
      createProblemDetails({
        type: "https://httpstatuses.com/400",
        title: "Bad Request",
        status: 400,
        detail: "Idempotency-Key is required.",
        instance: request.url,
        code: "idempotency_key_required",
        correlationId: identity.context.correlationId,
      }),
    );
  }

  const ifMatch = parseJobTemplateIfMatch(
    headerValue(request.headers["if-match"]),
  );
  if (!ifMatch.ok) {
    const status = ifMatch.code === "if_match_required" ? 428 : 400;
    return sendProblem(
      reply,
      createProblemDetails({
        type: `https://httpstatuses.com/${String(status)}`,
        title:
          status === 428 ? "Precondition Required" : "Bad Request",
        status,
        detail:
          status === 428
            ? "If-Match is required."
            : "If-Match is invalid.",
        instance: request.url,
        code: ifMatch.code,
        correlationId: identity.context.correlationId,
      }),
    );
  }

  const params = request.params as JobTemplateIdParams;
  if (ifMatch.templateId !== params.templateId) {
    return sendProblem(
      reply,
      createProblemDetails({
        type: "https://httpstatuses.com/400",
        title: "Bad Request",
        status: 400,
        detail: "If-Match does not refer to this Job Template.",
        instance: request.url,
        code: "invalid_if_match",
        correlationId: identity.context.correlationId,
      }),
    );
  }

  const body = request.body;
  const path = `/v1/job-templates/${params.templateId}/${options.pathSuffix}`;
  const result = await deps.application.execute(
    options.toCommand(params.templateId, ifMatch.version, body),
    {
      ...identity.context,
      idempotency: {
        key: idempotencyKey,
        fingerprint: buildIdempotencyFingerprint({
          method: options.method,
          path,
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
      identity.context.correlationId,
    );
  }

  reply.header("Operation-Id", result.operationId);
  reply.header(
    "ETag",
    buildJobTemplateEtag({
      templateId: result.value.id,
      version: result.value.version,
    }),
  );
  return reply.code(200).send(result.value);
}

async function handleCandidateMutation(
  request: FastifyRequest,
  reply: FastifyReply,
  deps: {
    application: AtsApplication;
    authenticate: (token: string) => Promise<Actor | null>;
    findActorById: (id: string) => Promise<Actor | null>;
    auditOperationExists: (operationId: string) => Promise<boolean>;
  },
) {
  const identity = await resolveIdentity(request, deps);
  if (identity.outcome !== "authenticated") {
    return sendIdentityFailure(reply, request, identity);
  }

  reply.header("Correlation-Id", identity.context.correlationId);

  const idempotencyKey = headerValue(request.headers["idempotency-key"]);
  if (idempotencyKey === undefined || idempotencyKey.length === 0) {
    return sendProblem(
      reply,
      createProblemDetails({
        type: "https://httpstatuses.com/400",
        title: "Bad Request",
        status: 400,
        detail: "Idempotency-Key is required.",
        instance: request.url,
        code: "idempotency_key_required",
        correlationId: identity.context.correlationId,
      }),
    );
  }

  const ifMatch = parseCandidateIfMatch(
    headerValue(request.headers["if-match"]),
  );
  if (!ifMatch.ok) {
    const status = ifMatch.code === "if_match_required" ? 428 : 400;
    return sendProblem(
      reply,
      createProblemDetails({
        type: `https://httpstatuses.com/${String(status)}`,
        title:
          status === 428 ? "Precondition Required" : "Bad Request",
        status,
        detail:
          status === 428
            ? "If-Match is required."
            : "If-Match is invalid.",
        instance: request.url,
        code: ifMatch.code,
        correlationId: identity.context.correlationId,
      }),
    );
  }

  const params = request.params as CandidateIdParams;
  if (ifMatch.candidateId !== params.candidateId) {
    return sendProblem(
      reply,
      createProblemDetails({
        type: "https://httpstatuses.com/400",
        title: "Bad Request",
        status: 400,
        detail: "If-Match does not refer to this Candidate.",
        instance: request.url,
        code: "invalid_if_match",
        correlationId: identity.context.correlationId,
      }),
    );
  }

  const body = request.body as UpdateCandidateBody;
  const result = await deps.application.execute(
    {
      type: "updateCandidate",
      candidateId: params.candidateId,
      expectedVersion: ifMatch.version,
      ...(body.name === undefined ? {} : { name: body.name }),
      ...(body.email === undefined ? {} : { email: body.email }),
    },
    {
      ...identity.context,
      idempotency: {
        key: idempotencyKey,
        fingerprint: buildIdempotencyFingerprint({
          method: "PATCH",
          path: `/v1/candidates/${params.candidateId}`,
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
      identity.context.correlationId,
    );
  }

  reply.header("Operation-Id", result.operationId);
  reply.header(
    "ETag",
    buildCandidateEtag({
      candidateId: result.value.id,
      version: result.value.version,
    }),
  );
  return reply.code(200).send(result.value);
}

function isHttpServerDependencies(
  value: ReadinessProbe | HttpServerDependencies,
): value is HttpServerDependencies {
  return "readiness" in value;
}

function normalizeDependencies(
  readinessOrDeps: ReadinessProbe | HttpServerDependencies,
  maybeLogger: FastifyServerOptions["logger"],
): HttpServerDependencies {
  if (isHttpServerDependencies(readinessOrDeps)) {
    return readinessOrDeps;
  }

  return {
    readiness: readinessOrDeps,
    logger: maybeLogger,
  };
}
