import { randomUUID } from "node:crypto";

import type {
  AtsApplication,
  ExecuteContext,
  ExecuteResult,
  QueryResult,
} from "./ats-application.js";
import { hashToken } from "./actor-credentials.js";
import { assertAuthorized, resolveOperationName } from "./authorization.js";
import type { AccessChallengeDeliveryPort } from "./candidate-access/access-challenge-delivery.js";
import { createLoggingAccessChallengeDelivery } from "./candidate-access/access-challenge-delivery.js";
import type { Command } from "./contracts/commands.js";
import type { ApplicationContext } from "./contracts/context.js";
import type {
  ApplicationListPage,
  AuditListPage,
  CandidateApplicationListPage,
  CandidateListPage,
  JobListPage,
  JobTemplateListPage,
  QueryRequest,
} from "./contracts/queries.js";
import type {
  Application,
  ApplicationStatus,
  ChangeApplicationStatusResult,
} from "../domain/applications/application.js";
import {
  createApplication,
  hireApplication,
  moveApplication,
  rejectApplication,
  reopenApplication,
  withdrawApplication,
} from "../domain/applications/application.js";
import {
  issueAccessChallenge,
  issueAccessSession,
  resolveAccessSession,
  revokeAccessSession,
  verifyAccessChallenge,
} from "../domain/candidate-access/candidate-access.js";
import { toJobApplyProjection } from "./jobs/job-apply-projection.js";
import { submitEvaluation } from "../domain/evaluations/evaluation.js";
import { recordInterview } from "../domain/interviews/interview.js";
import { addApplicationNote } from "../domain/application-notes/application-note.js";
import type { Candidate } from "../domain/candidates/candidate.js";
import {
  createCandidate,
  normalizeCandidateEmail,
  updateCandidate,
} from "../domain/candidates/candidate.js";
import type { JobTemplate } from "../domain/job-templates/job-template.js";
import {
  createJobTemplate,
  createJobTemplateFromBlueprint,
  reconfigureJobTemplateEvaluationRubric,
  reconfigureJobTemplateHiringProcess,
  updateJobTemplateBasics,
  updateJobTemplateCandidateForm,
  updateJobTemplateCompensation,
  updateJobTemplateHiringTeam,
  updateJobTemplateLocationWorkMode,
  updateJobTemplateRequisition,
  updateJobTemplateRoleDetails,
} from "../domain/job-templates/job-template.js";
import type { Job, JobStatus } from "../domain/jobs/job.js";
import {
  closeJob,
  createDraftJob,
  createDraftJobFromBlueprint,
  openJob,
  reconfigureEvaluationRubric,
  reconfigureHiringProcess,
  reopenJob,
  updateJobBasics,
  updateJobCandidateForm,
  updateJobCompensation,
  updateJobDetails,
  updateJobHiringTeam,
  updateJobLocationWorkMode,
  updateJobRequisition,
  updateJobRoleDetails,
} from "../domain/jobs/job.js";
import {
  toApplicationCatalogItem,
  type ApplicationCatalogRow,
} from "./applications/application-catalog-item.js";
import { toApplicationRepresentation } from "./applications/application-representation.js";
import { toCandidateApplicationRepresentation } from "./applications/candidate-application-representation.js";
import {
  hasScreeningKnockoutDecision,
  toCandidateApplicationListItem,
} from "./applications/candidate-application-list-item.js";
import { toApplicationDetailRepresentation } from "./applications/application-detail-representation.js";
import type { ApplicationDetail } from "./applications/application-detail-representation.js";
import { toApplicationNoteRepresentation } from "./application-notes/application-note-representation.js";
import { toApplicationStatusChangeRepresentation } from "./applications/application-status-change-representation.js";
import { toMoveApplicationRepresentation } from "./applications/move-application-representation.js";
import { toEvaluationRepresentation } from "./evaluations/evaluation-representation.js";
import { toInterviewRepresentation } from "./interviews/interview-representation.js";
import {
  decodeApplicationListCursor,
  encodeApplicationListCursor,
  resolveApplicationListLimit,
} from "./applications/application-list-cursor.js";
import {
  decodeAuditListCursor,
  encodeAuditListCursor,
  resolveAuditListLimit,
  type AuditListFilters,
} from "./audit/audit-list-cursor.js";
import {
  toCandidateCatalogItem,
  type CandidateCatalogRow,
} from "./candidates/candidate-catalog-item.js";
import {
  decodeCandidateListCursor,
  encodeCandidateListCursor,
  resolveCandidateListLimit,
} from "./candidates/candidate-list-cursor.js";
import { toCandidateRepresentation } from "./candidates/candidate-representation.js";
import {
  decodeJobListCursor,
  encodeJobListCursor,
  resolveJobListLimit,
} from "./jobs/job-list-cursor.js";
import { toJobCatalogItem, type JobListRow } from "./jobs/job-catalog-item.js";
import { toJobRepresentation } from "./jobs/job-representation.js";
import { toScreeningQuestionRepresentation } from "./jobs/screening-question-representation.js";
import {
  decodeJobTemplateListCursor,
  encodeJobTemplateListCursor,
  resolveJobTemplateListLimit,
} from "./job-templates/job-template-list-cursor.js";
import { toJobTemplateCatalogItem } from "./job-templates/job-template-catalog-item.js";
import { toJobTemplateRepresentation } from "./job-templates/job-template-representation.js";
import type {
  AuditEntry,
  TransactionManager,
  UnitOfWork,
} from "./persistence/unit-of-work.js";

const OPERATION_VERSION = 1;
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export interface JobQueries {
  listJobs(input: {
    status?: JobStatus;
    limit: number;
    cursor: { createdAt: Date; id: string } | null;
  }): Promise<{
    data: JobListRow[];
    hasMore: boolean;
  }>;
  getJob(jobId: string): Promise<Job | null>;
}

export interface JobTemplateQueries {
  listJobTemplates(input: {
    limit: number;
    cursor: { createdAt: Date; id: string } | null;
  }): Promise<{
    data: JobTemplate[];
    hasMore: boolean;
  }>;
  getJobTemplate(templateId: string): Promise<JobTemplate | null>;
}

export interface CandidateQueries {
  listCandidates(input: {
    q?: string;
    limit: number;
    cursor: { createdAt: Date; id: string } | null;
  }): Promise<{
    data: CandidateCatalogRow[];
    hasMore: boolean;
  }>;
  getCandidate(candidateId: string): Promise<Candidate | null>;
}

export interface ApplicationQueries {
  listApplications(input: {
    jobId?: string;
    candidateId?: string;
    status?: ApplicationStatus;
    currentStageId?: string;
    limit: number;
    cursor: { createdAt: Date; id: string } | null;
  }): Promise<{
    data: ApplicationCatalogRow[];
    hasMore: boolean;
  }>;
  getApplicationDetail(
    applicationId: string,
  ): Promise<ApplicationDetail | null>;
}

export interface AuditQueries {
  listAuditEntries(input: {
    filters: AuditListFilters;
    limit: number;
    cursor: { occurredAt: Date; operationId: string } | null;
  }): Promise<{
    data: AuditEntry[];
    hasMore: boolean;
  }>;
}

export function createAtsApplication(deps: {
  jobs: JobQueries;
  jobTemplates: JobTemplateQueries;
  candidates: CandidateQueries;
  applications: ApplicationQueries;
  audit: AuditQueries;
  transactions?: TransactionManager;
  createId?: () => string;
  now?: () => Date;
  createAccessToken?: () => string;
  accessChallengeDelivery?: AccessChallengeDeliveryPort;
}): AtsApplication {
  const createId = deps.createId ?? randomUUID;
  const now = deps.now ?? (() => new Date());
  const createAccessToken = deps.createAccessToken ?? randomUUID;
  const accessChallengeDelivery =
    deps.accessChallengeDelivery ?? createLoggingAccessChallengeDelivery();

  return {
    async execute(
      command: Command,
      context: ExecuteContext,
    ): Promise<ExecuteResult> {
      if (deps.transactions === undefined) {
        throw new Error("TransactionManager is required for execute");
      }

      if (context.idempotency === undefined) {
        return { outcome: "rejected", code: "idempotency_key_required" };
      }

      const transactions = deps.transactions;
      const idempotency = context.idempotency;
      const operation = resolveOperationName(command);

      return transactions.run(async (uow) => {
        const begin = await uow.idempotency.begin({
          actorId: context.actor.id,
          key: idempotency.key,
          fingerprint: idempotency.fingerprint,
        });

        if (begin.kind === "in_progress") {
          return { outcome: "rejected", code: "idempotency_in_progress" };
        }
        if (begin.kind === "fingerprint_mismatch") {
          return { outcome: "rejected", code: "idempotency_key_reuse" };
        }
        if (begin.kind === "replay") {
          return replayResult(begin.record.resultEnvelope);
        }

        const authorization = assertAuthorized(context, operation);
        if (!authorization.ok) {
          return persistRejection({
            uow,
            context,
            idempotency,
            createId,
            now,
            operationName: operation,
            code: authorization.code,
            resources: commandResources(command),
            payload: {
              schemaName: operation,
              schemaVersion: OPERATION_VERSION,
            },
          });
        }

        switch (command.type) {
          case "createJob":
            return executeCreateJob({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "createJobTemplate":
            return executeCreateJobTemplate({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "createJobFromTemplate":
            return executeCreateJobFromTemplate({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "createJobTemplateFromJob":
            return executeCreateJobTemplateFromJob({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "duplicateJob":
            return executeDuplicateJob({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "updateJobTemplateBasics":
            return executeUpdateJobTemplateBasics({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "updateJobTemplateRoleDetails":
            return executeUpdateJobTemplateRoleDetails({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "updateJobTemplateLocationWorkMode":
            return executeUpdateJobTemplateLocationWorkMode({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "updateJobTemplateCompensation":
            return executeUpdateJobTemplateCompensation({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "updateJobTemplateRequisition":
            return executeUpdateJobTemplateRequisition({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "updateJobTemplateHiringTeam":
            return executeUpdateJobTemplateHiringTeam({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "updateJobTemplateCandidateForm":
            return executeUpdateJobTemplateCandidateForm({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "reconfigureJobTemplateHiringProcess":
            return executeReconfigureJobTemplateHiringProcess({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "reconfigureJobTemplateEvaluationRubric":
            return executeReconfigureJobTemplateEvaluationRubric({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "reconfigureHiringProcess":
            return executeReconfigureHiringProcess({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "reconfigureEvaluationRubric":
            return executeReconfigureEvaluationRubric({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "updateJobDetails":
            return executeUpdateJobDetails({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "updateJobBasics":
            return executeUpdateJobBasics({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "updateJobRoleDetails":
            return executeUpdateJobRoleDetails({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "updateJobLocationWorkMode":
            return executeUpdateJobLocationWorkMode({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "updateJobCompensation":
            return executeUpdateJobCompensation({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "updateJobRequisition":
            return executeUpdateJobRequisition({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "updateJobHiringTeam":
            return executeUpdateJobHiringTeam({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "updateJobCandidateForm":
            return executeUpdateJobCandidateForm({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "openJob":
            return executeJobStatusTransition({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
              operationName: "openJob",
              transition: openJob,
            });
          case "closeJob":
            return executeJobStatusTransition({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
              operationName: "closeJob",
              transition: closeJob,
            });
          case "reopenJob":
            return executeJobStatusTransition({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
              operationName: "reopenJob",
              transition: reopenJob,
            });
          case "createCandidate":
            return executeCreateCandidate({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "updateCandidate":
            return executeUpdateCandidate({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "createApplication":
            return executeCreateApplication({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "createCandidateApplication":
            return executeCreateCandidateApplication({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "moveApplication":
            return executeMoveApplication({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "hireApplication":
            return executeChangeApplicationStatus({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
              operationName: "hireApplication",
              toStatus: "hired",
              transition: (args) =>
                hireApplication({
                  ...args,
                  justification: args.justification ?? "",
                }),
            });
          case "rejectApplication":
            return executeChangeApplicationStatus({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
              operationName: "rejectApplication",
              toStatus: "rejected",
              transition: (args) =>
                rejectApplication({
                  ...args,
                  justification: args.justification ?? "",
                }),
            });
          case "withdrawApplication":
            return executeChangeApplicationStatus({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
              operationName: "withdrawApplication",
              toStatus: "withdrawn",
              transition: withdrawApplication,
            });
          case "reopenApplication":
            return executeChangeApplicationStatus({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
              operationName: "reopenApplication",
              toStatus: "active",
              transition: (args) =>
                reopenApplication({
                  ...args,
                  justification: args.justification ?? "",
                }),
            });
          case "submitEvaluation":
            return executeSubmitEvaluation({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "recordInterview":
            return executeRecordInterview({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "addApplicationNote":
            return executeAddApplicationNote({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
          case "requestCandidateAccess":
            return executeRequestCandidateAccess({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
              createAccessToken,
              accessChallengeDelivery,
            });
          case "verifyCandidateAccess":
            return executeVerifyCandidateAccess({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
              createAccessToken,
            });
          case "revokeCandidateAccessSession":
            return executeRevokeCandidateAccessSession({
              uow,
              command,
              context,
              idempotency,
              createId,
              now,
            });
        }
      });
    },

    async query(
      request: QueryRequest,
      context: ApplicationContext,
    ): Promise<QueryResult> {
      const operation = resolveOperationName(request);
      const authorization = assertAuthorized(context, operation);
      if (!authorization.ok) {
        return { outcome: "rejected", code: authorization.code };
      }

      if (request.type === "listJobs") {
        const limitResult = resolveJobListLimit(request.limit);
        if (!limitResult.ok) {
          return { outcome: "rejected", code: limitResult.code };
        }

        const filters = {
          ...(request.status === undefined ? {} : { status: request.status }),
        };

        let cursor: { createdAt: Date; id: string } | null = null;
        if (request.cursor !== undefined) {
          const decoded = decodeJobListCursor(request.cursor, filters);
          if (!decoded.ok) {
            return { outcome: "rejected", code: decoded.code };
          }
          cursor = { createdAt: decoded.createdAt, id: decoded.id };
        }

        const page = await deps.jobs.listJobs({
          ...filters,
          limit: limitResult.limit,
          cursor,
        });

        const last = page.data[page.data.length - 1];
        const nextCursor =
          page.hasMore && last !== undefined
            ? encodeJobListCursor({
                createdAt: last.job.createdAt,
                id: last.job.id,
                filters,
              })
            : null;

        const value: JobListPage = {
          data: page.data.map(({ job, applicationCount }) =>
            toJobCatalogItem(job, applicationCount),
          ),
          page: { nextCursor },
        };
        return { outcome: "succeeded", value };
      }

      if (request.type === "getJob") {
        const job = await deps.jobs.getJob(request.jobId);
        if (job === null) {
          return { outcome: "rejected", code: "job_not_found" };
        }

        return { outcome: "succeeded", value: toJobRepresentation(job) };
      }

      if (request.type === "getJobApplyProjection") {
        if (deps.transactions === undefined) {
          throw new Error("TransactionManager is required for getJobApplyProjection");
        }

        const storedSession = await deps.transactions.run(async (uow) =>
          uow.candidateAccess.findSessionByTokenHash(
            hashToken(request.sessionToken),
          ),
        );
        const resolved = resolveAccessSession({
          session: storedSession,
          now,
        });
        if (!resolved.ok) {
          return { outcome: "rejected", code: resolved.code };
        }

        const job = await deps.jobs.getJob(request.jobId);
        if (job === null) {
          return { outcome: "rejected", code: "job_not_found" };
        }
        if (job.status !== "open") {
          return { outcome: "rejected", code: "job_not_open" };
        }

        return {
          outcome: "succeeded",
          value: toJobApplyProjection(job),
        };
      }

      if (request.type === "listJobTemplates") {
        const limitResult = resolveJobTemplateListLimit(request.limit);
        if (!limitResult.ok) {
          return { outcome: "rejected", code: limitResult.code };
        }

        const filters = {};

        let cursor: { createdAt: Date; id: string } | null = null;
        if (request.cursor !== undefined) {
          const decoded = decodeJobTemplateListCursor(request.cursor, filters);
          if (!decoded.ok) {
            return { outcome: "rejected", code: decoded.code };
          }
          cursor = { createdAt: decoded.createdAt, id: decoded.id };
        }

        const page = await deps.jobTemplates.listJobTemplates({
          limit: limitResult.limit,
          cursor,
        });

        const last = page.data[page.data.length - 1];
        const nextCursor =
          page.hasMore && last !== undefined
            ? encodeJobTemplateListCursor({
                createdAt: last.createdAt,
                id: last.id,
                filters,
              })
            : null;

        const value: JobTemplateListPage = {
          data: page.data.map(toJobTemplateCatalogItem),
          page: { nextCursor },
        };
        return { outcome: "succeeded", value };
      }

      if (request.type === "getJobTemplate") {
        const template = await deps.jobTemplates.getJobTemplate(
          request.templateId,
        );
        if (template === null) {
          return { outcome: "rejected", code: "job_template_not_found" };
        }

        return {
          outcome: "succeeded",
          value: toJobTemplateRepresentation(template),
        };
      }

      if (request.type === "listCandidates") {
        const limitResult = resolveCandidateListLimit(request.limit);
        if (!limitResult.ok) {
          return { outcome: "rejected", code: limitResult.code };
        }

        const filters = {
          ...(request.q === undefined ? {} : { q: request.q }),
        };

        let cursor: { createdAt: Date; id: string } | null = null;
        if (request.cursor !== undefined) {
          const decoded = decodeCandidateListCursor(request.cursor, filters);
          if (!decoded.ok) {
            return { outcome: "rejected", code: decoded.code };
          }
          cursor = { createdAt: decoded.createdAt, id: decoded.id };
        }

        const page = await deps.candidates.listCandidates({
          ...filters,
          limit: limitResult.limit,
          cursor,
        });

        const last = page.data[page.data.length - 1];
        const nextCursor =
          page.hasMore && last !== undefined
            ? encodeCandidateListCursor({
                createdAt: last.createdAt,
                id: last.id,
                filters,
              })
            : null;

        const value: CandidateListPage = {
          data: page.data.map(toCandidateCatalogItem),
          page: { nextCursor },
        };
        return { outcome: "succeeded", value };
      }

      if (request.type === "getCandidate") {
        const candidate = await deps.candidates.getCandidate(
          request.candidateId,
        );
        if (candidate === null) {
          return { outcome: "rejected", code: "candidate_not_found" };
        }

        return {
          outcome: "succeeded",
          value: toCandidateRepresentation(candidate),
        };
      }

      if (request.type === "listApplications") {
        const limitResult = resolveApplicationListLimit(request.limit);
        if (!limitResult.ok) {
          return { outcome: "rejected", code: limitResult.code };
        }

        const filters = {
          ...(request.jobId === undefined ? {} : { jobId: request.jobId }),
          ...(request.candidateId === undefined
            ? {}
            : { candidateId: request.candidateId }),
          ...(request.status === undefined ? {} : { status: request.status }),
          ...(request.currentStageId === undefined
            ? {}
            : { currentStageId: request.currentStageId }),
        };

        let cursor: { createdAt: Date; id: string } | null = null;
        if (request.cursor !== undefined) {
          const decoded = decodeApplicationListCursor(request.cursor, filters);
          if (!decoded.ok) {
            return { outcome: "rejected", code: decoded.code };
          }
          cursor = { createdAt: decoded.createdAt, id: decoded.id };
        }

        const page = await deps.applications.listApplications({
          ...filters,
          limit: limitResult.limit,
          cursor,
        });

        const last = page.data[page.data.length - 1];
        const nextCursor =
          page.hasMore && last !== undefined
            ? encodeApplicationListCursor({
                createdAt: last.createdAt,
                id: last.id,
                filters,
              })
            : null;

        const value: ApplicationListPage = {
          data: page.data.map(toApplicationCatalogItem),
          page: { nextCursor },
        };
        return { outcome: "succeeded", value };
      }

      if (request.type === "getApplication") {
        const detail = await deps.applications.getApplicationDetail(
          request.applicationId,
        );
        if (detail === null) {
          return { outcome: "rejected", code: "application_not_found" };
        }

        return {
          outcome: "succeeded",
          value: toApplicationDetailRepresentation(detail),
        };
      }

      if (request.type === "listMyApplications") {
        if (deps.transactions === undefined) {
          throw new Error("TransactionManager is required for listMyApplications");
        }

        const storedSession = await deps.transactions.run(async (uow) =>
          uow.candidateAccess.findSessionByTokenHash(
            hashToken(request.sessionToken),
          ),
        );
        const resolved = resolveAccessSession({
          session: storedSession,
          now,
        });
        if (!resolved.ok) {
          return { outcome: "rejected", code: resolved.code };
        }

        const limitResult = resolveApplicationListLimit(request.limit);
        if (!limitResult.ok) {
          return { outcome: "rejected", code: limitResult.code };
        }

        const filters = {
          candidateId: resolved.session.candidateId,
        };

        let cursor: { createdAt: Date; id: string } | null = null;
        if (request.cursor !== undefined) {
          const decoded = decodeApplicationListCursor(request.cursor, filters);
          if (!decoded.ok) {
            return { outcome: "rejected", code: decoded.code };
          }
          cursor = { createdAt: decoded.createdAt, id: decoded.id };
        }

        const page = await deps.applications.listApplications({
          ...filters,
          limit: limitResult.limit,
          cursor,
        });

        const data: CandidateApplicationListPage["data"] = [];
        for (const row of page.data) {
          const detail = await deps.applications.getApplicationDetail(row.id);
          if (detail === null) {
            throw new Error(
              `Application ${row.id} listed for candidate but detail was not found`,
            );
          }
          data.push(toCandidateApplicationListItem(detail));
        }

        const last = page.data[page.data.length - 1];
        const nextCursor =
          page.hasMore && last !== undefined
            ? encodeApplicationListCursor({
                createdAt: last.createdAt,
                id: last.id,
                filters,
              })
            : null;

        const value: CandidateApplicationListPage = {
          data,
          page: { nextCursor },
        };
        return { outcome: "succeeded", value };
      }

      if (
        request.type === "suggestJobSources" ||
        request.type === "suggestEvaluationRubric"
      ) {
        return { outcome: "rejected", code: "invalid_input" };
      }

      if (request.type === "getMyApplication") {
        if (deps.transactions === undefined) {
          throw new Error("TransactionManager is required for getMyApplication");
        }

        const storedSession = await deps.transactions.run(async (uow) =>
          uow.candidateAccess.findSessionByTokenHash(
            hashToken(request.sessionToken),
          ),
        );
        const resolved = resolveAccessSession({
          session: storedSession,
          now,
        });
        if (!resolved.ok) {
          return { outcome: "rejected", code: resolved.code };
        }

        const detail = await deps.applications.getApplicationDetail(
          request.applicationId,
        );
        if (
          detail === null ||
          detail.application.candidateId !== resolved.session.candidateId
        ) {
          return { outcome: "rejected", code: "application_not_found" };
        }

        const screeningKnockout = hasScreeningKnockoutDecision(detail);

        return {
          outcome: "succeeded",
          value: toCandidateApplicationRepresentation({
            application: detail.application,
            jobTitle: detail.job.title,
            screeningKnockout,
          }),
        };
      }

      const limitResult = resolveAuditListLimit(request.limit);
      if (!limitResult.ok) {
        return { outcome: "rejected", code: limitResult.code };
      }

      const filtersResult = parseAuditListFilters(request);
      if (!filtersResult.ok) {
        return { outcome: "rejected", code: filtersResult.code };
      }
      const filters = filtersResult.filters;

      let cursor: { occurredAt: Date; operationId: string } | null = null;
      if (request.cursor !== undefined) {
        const decoded = decodeAuditListCursor(request.cursor, filters);
        if (!decoded.ok) {
          return { outcome: "rejected", code: decoded.code };
        }
        cursor = {
          occurredAt: decoded.occurredAt,
          operationId: decoded.operationId,
        };
      }

      const page = await deps.audit.listAuditEntries({
        filters,
        limit: limitResult.limit,
        cursor,
      });

      const last = page.data[page.data.length - 1];
      const nextCursor =
        page.hasMore && last !== undefined
          ? encodeAuditListCursor({
              occurredAt: last.occurredAt,
              operationId: last.operationId,
              filters,
            })
          : null;

      const value: AuditListPage = {
        data: page.data.map((entry) => toAuditEntryRepresentation(entry)),
        page: { nextCursor },
      };
      return { outcome: "succeeded", value };
    },
  };
}

function parseAuditListFilters(
  request: Extract<QueryRequest, { type: "listAuditEntries" }>,
):
  | { ok: true; filters: AuditListFilters }
  | { ok: false; code: "invalid_input" } {
  let occurredFrom: Date | undefined;
  if (request.occurredFrom !== undefined) {
    occurredFrom = new Date(request.occurredFrom);
    if (Number.isNaN(occurredFrom.getTime())) {
      return { ok: false, code: "invalid_input" };
    }
  }

  let occurredTo: Date | undefined;
  if (request.occurredTo !== undefined) {
    occurredTo = new Date(request.occurredTo);
    if (Number.isNaN(occurredTo.getTime())) {
      return { ok: false, code: "invalid_input" };
    }
  }

  return {
    ok: true,
    filters: {
      ...(occurredFrom === undefined ? {} : { occurredFrom }),
      ...(occurredTo === undefined ? {} : { occurredTo }),
      ...(request.actorId === undefined ? {} : { actorId: request.actorId }),
      ...(request.actorType === undefined
        ? {}
        : { actorType: request.actorType }),
      ...(request.operationName === undefined
        ? {}
        : { operationName: request.operationName }),
      ...(request.resourceType === undefined
        ? {}
        : { resourceType: request.resourceType }),
      ...(request.resourceId === undefined
        ? {}
        : { resourceId: request.resourceId }),
      ...(request.result === undefined ? {} : { result: request.result }),
      ...(request.correlationId === undefined
        ? {}
        : { correlationId: request.correlationId }),
    },
  };
}

function toAuditEntryRepresentation(
  entry: AuditEntry,
): AuditListPage["data"][number] {
  return {
    operationId: entry.operationId,
    operationName: entry.operationName,
    operationVersion: entry.operationVersion,
    actorId: entry.actorId,
    delegatedRecruiterId: entry.delegatedRecruiterId,
    correlationId: entry.correlationId,
    causationId: entry.causationId,
    occurredAt: entry.occurredAt.toISOString(),
    result: entry.result,
    rejectionCode: entry.rejectionCode,
    resources: entry.resources.map((resource) => ({
      resourceType: resource.resourceType,
      resourceId: resource.resourceId,
    })),
    payload: entry.payload as AuditListPage["data"][number]["payload"],
  };
}

function commandResources(command: Command): AuditEntry["resources"] {
  if (
    command.type === "createJob" ||
    command.type === "createJobTemplate" ||
    command.type === "createCandidate" ||
    command.type === "createApplication" ||
    command.type === "createCandidateApplication" ||
    command.type === "requestCandidateAccess" ||
    command.type === "verifyCandidateAccess" ||
    command.type === "revokeCandidateAccessSession"
  ) {
    return [];
  }
  if (command.type === "createJobFromTemplate") {
    return [
      { resourceType: "job_template", resourceId: command.templateId },
    ];
  }
  if (command.type === "createJobTemplateFromJob") {
    return [{ resourceType: "job", resourceId: command.jobId }];
  }
  if (command.type === "duplicateJob") {
    return [{ resourceType: "job", resourceId: command.jobId }];
  }
  if (command.type === "updateCandidate") {
    return [{ resourceType: "candidate", resourceId: command.candidateId }];
  }
  if (
    command.type === "moveApplication" ||
    command.type === "hireApplication" ||
    command.type === "rejectApplication" ||
    command.type === "withdrawApplication" ||
    command.type === "reopenApplication" ||
    command.type === "submitEvaluation" ||
    command.type === "recordInterview" ||
    command.type === "addApplicationNote"
  ) {
    return [
      { resourceType: "application", resourceId: command.applicationId },
    ];
  }
  if (
    command.type === "updateJobTemplateBasics" ||
    command.type === "updateJobTemplateRoleDetails" ||
    command.type === "updateJobTemplateLocationWorkMode" ||
    command.type === "updateJobTemplateCompensation" ||
    command.type === "updateJobTemplateRequisition" ||
    command.type === "updateJobTemplateHiringTeam" ||
    command.type === "updateJobTemplateCandidateForm" ||
    command.type === "reconfigureJobTemplateHiringProcess" ||
    command.type === "reconfigureJobTemplateEvaluationRubric"
  ) {
    return [
      { resourceType: "job_template", resourceId: command.templateId },
    ];
  }
  return [{ resourceType: "job", resourceId: command.jobId }];
}

function replayResult(envelope: unknown): ExecuteResult {
  const replayed = envelope as ExecuteResult;
  if (replayed.outcome === "succeeded" || replayed.outcome === "replayed") {
    return {
      outcome: "replayed",
      operationId: replayed.operationId,
      value: replayed.value,
    };
  }

  return {
    outcome: "rejected",
    code: replayed.code,
    ...(replayed.operationId === undefined
      ? {}
      : { operationId: replayed.operationId }),
  };
}

async function executeCreateJob(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "createJob" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const created = createDraftJob({
    title: input.command.title,
    createId: input.createId,
    now: input.now,
  });
  if (!created.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createJob",
      code: created.code,
      resources: [],
      payload: {
        schemaName: "createJob",
        schemaVersion: OPERATION_VERSION,
      },
    });
  }

  const job = created.job;
  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobRepresentation(job);

  await input.uow.jobs.insert(job);

  const auditEntry: AuditEntry = {
    operationId,
    operationName: "createJob",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [{ resourceType: "job", resourceId: job.id }],
    payload: {
      schemaName: "createJob",
      schemaVersion: OPERATION_VERSION,
      jobId: job.id,
      title: job.title,
      description: job.description,
      stageIds: job.stages.map((stage) => stage.id),
    },
  };
  await input.uow.audit.insert(auditEntry);

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeCreateJobTemplate(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "createJobTemplate" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const created = createJobTemplate({
    name: input.command.name,
    createId: input.createId,
    now: input.now,
  });
  if (!created.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createJobTemplate",
      code: created.code,
      resources: [],
      payload: {
        schemaName: "createJobTemplate",
        schemaVersion: OPERATION_VERSION,
      },
    });
  }

  const template = created.template;
  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobTemplateRepresentation(template);

  await input.uow.jobTemplates.insert(template);

  const auditEntry: AuditEntry = {
    operationId,
    operationName: "createJobTemplate",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [{ resourceType: "job_template", resourceId: template.id }],
    payload: {
      schemaName: "createJobTemplate",
      schemaVersion: OPERATION_VERSION,
      templateId: template.id,
      name: template.name,
    },
  };
  await input.uow.audit.insert(auditEntry);

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeCreateJobFromTemplate(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "createJobFromTemplate" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const template = await input.uow.jobTemplates.getForUpdate(
    input.command.templateId,
  );
  if (template === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createJobFromTemplate",
      code: "job_template_not_found",
      resources: [
        { resourceType: "job_template", resourceId: input.command.templateId },
      ],
      payload: {
        schemaName: "createJobFromTemplate",
        schemaVersion: OPERATION_VERSION,
        templateId: input.command.templateId,
      },
    });
  }

  const created = createDraftJobFromBlueprint({
    title: input.command.title,
    blueprint: template,
    createId: input.createId,
    now: input.now,
    sourcedFromTemplateId: template.id,
  });
  if (!created.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createJobFromTemplate",
      code: created.code,
      resources: [
        { resourceType: "job_template", resourceId: template.id },
      ],
      payload: {
        schemaName: "createJobFromTemplate",
        schemaVersion: OPERATION_VERSION,
        templateId: template.id,
      },
    });
  }

  const job = created.job;
  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobRepresentation(job);

  await input.uow.jobs.insert(job);

  const auditEntry: AuditEntry = {
    operationId,
    operationName: "createJobFromTemplate",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [
      { resourceType: "job", resourceId: job.id },
      { resourceType: "job_template", resourceId: template.id },
    ],
    payload: {
      schemaName: "createJobFromTemplate",
      schemaVersion: OPERATION_VERSION,
      jobId: job.id,
      templateId: template.id,
      title: job.title,
    },
  };
  await input.uow.audit.insert(auditEntry);

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeCreateJobTemplateFromJob(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "createJobTemplateFromJob" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const job = await input.uow.jobs.getForUpdate(input.command.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createJobTemplateFromJob",
      code: "job_not_found",
      resources: [{ resourceType: "job", resourceId: input.command.jobId }],
      payload: {
        schemaName: "createJobTemplateFromJob",
        schemaVersion: OPERATION_VERSION,
        jobId: input.command.jobId,
      },
    });
  }

  const name = input.command.name ?? job.title;
  const created = createJobTemplateFromBlueprint({
    name,
    blueprint: job,
    createId: input.createId,
    now: input.now,
  });
  if (!created.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createJobTemplateFromJob",
      code: created.code,
      resources: [{ resourceType: "job", resourceId: job.id }],
      payload: {
        schemaName: "createJobTemplateFromJob",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
      },
    });
  }

  const template = created.template;
  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobTemplateRepresentation(template);

  await input.uow.jobTemplates.insert(template);

  const auditEntry: AuditEntry = {
    operationId,
    operationName: "createJobTemplateFromJob",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [
      { resourceType: "job_template", resourceId: template.id },
      { resourceType: "job", resourceId: job.id },
    ],
    payload: {
      schemaName: "createJobTemplateFromJob",
      schemaVersion: OPERATION_VERSION,
      templateId: template.id,
      jobId: job.id,
      name: template.name,
    },
  };
  await input.uow.audit.insert(auditEntry);

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeDuplicateJob(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "duplicateJob" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const source = await input.uow.jobs.getForUpdate(input.command.jobId);
  if (source === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "duplicateJob",
      code: "job_not_found",
      resources: [{ resourceType: "job", resourceId: input.command.jobId }],
      payload: {
        schemaName: "duplicateJob",
        schemaVersion: OPERATION_VERSION,
        jobId: input.command.jobId,
      },
    });
  }

  const created = createDraftJobFromBlueprint({
    title: input.command.title,
    blueprint: source,
    createId: input.createId,
    now: input.now,
    sourcedFromJobId: source.id,
  });
  if (!created.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "duplicateJob",
      code: created.code,
      resources: [{ resourceType: "job", resourceId: source.id }],
      payload: {
        schemaName: "duplicateJob",
        schemaVersion: OPERATION_VERSION,
        jobId: source.id,
      },
    });
  }

  const job = created.job;
  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobRepresentation(job);

  await input.uow.jobs.insert(job);

  const auditEntry: AuditEntry = {
    operationId,
    operationName: "duplicateJob",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [
      { resourceType: "job", resourceId: job.id },
      { resourceType: "job", resourceId: source.id },
    ],
    payload: {
      schemaName: "duplicateJob",
      schemaVersion: OPERATION_VERSION,
      jobId: job.id,
      sourceJobId: source.id,
      title: job.title,
    },
  };
  await input.uow.audit.insert(auditEntry);

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeJobTemplateMutation(input: {
  uow: UnitOfWork;
  templateId: string;
  operationName: string;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
  mutate: (
    template: JobTemplate,
  ) =>
    | { ok: true; template: JobTemplate }
    | { ok: false; code: string };
  auditPayload: (template: JobTemplate) => Record<string, unknown>;
}): Promise<ExecuteResult> {
  const template = await input.uow.jobTemplates.getForUpdate(input.templateId);
  if (template === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: input.operationName,
      code: "job_template_not_found",
      resources: [
        { resourceType: "job_template", resourceId: input.templateId },
      ],
      payload: {
        schemaName: input.operationName,
        schemaVersion: OPERATION_VERSION,
        templateId: input.templateId,
      },
    });
  }

  const updated = input.mutate(template);
  if (!updated.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: input.operationName,
      code: updated.code,
      resources: [{ resourceType: "job_template", resourceId: template.id }],
      payload: {
        schemaName: input.operationName,
        schemaVersion: OPERATION_VERSION,
        templateId: template.id,
      },
    });
  }

  await input.uow.jobTemplates.save(updated.template);

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobTemplateRepresentation(updated.template);
  await input.uow.audit.insert({
    operationId,
    operationName: input.operationName,
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [
      { resourceType: "job_template", resourceId: updated.template.id },
    ],
    payload: {
      schemaName: input.operationName,
      schemaVersion: OPERATION_VERSION,
      ...input.auditPayload(updated.template),
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeUpdateJobTemplateBasics(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "updateJobTemplateBasics" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  return executeJobTemplateMutation({
    uow: input.uow,
    templateId: input.command.templateId,
    operationName: "updateJobTemplateBasics",
    context: input.context,
    idempotency: input.idempotency,
    createId: input.createId,
    now: input.now,
    mutate: (template) =>
      updateJobTemplateBasics({
        template,
        expectedVersion: input.command.expectedVersion,
        title: input.command.title,
        department: input.command.department,
        employmentType: input.command.employmentType,
        seniority: input.command.seniority,
        headcount: input.command.headcount,
        now: input.now,
      }),
    auditPayload: (template) => ({
      templateId: template.id,
      title: template.title,
      department: template.department,
      employmentType: template.employmentType,
      seniority: template.seniority,
      headcount: template.headcount,
      version: template.version,
    }),
  });
}

async function executeUpdateJobTemplateRoleDetails(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "updateJobTemplateRoleDetails" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  return executeJobTemplateMutation({
    uow: input.uow,
    templateId: input.command.templateId,
    operationName: "updateJobTemplateRoleDetails",
    context: input.context,
    idempotency: input.idempotency,
    createId: input.createId,
    now: input.now,
    mutate: (template) =>
      updateJobTemplateRoleDetails({
        template,
        expectedVersion: input.command.expectedVersion,
        description: input.command.description,
        responsibilities: input.command.responsibilities,
        requirements: input.command.requirements,
        ...(input.command.niceToHaves === undefined
          ? {}
          : { niceToHaves: input.command.niceToHaves }),
        now: input.now,
      }),
    auditPayload: (template) => ({
      templateId: template.id,
      description: template.description,
      responsibilities: template.responsibilities,
      requirements: template.requirements,
      niceToHaves: template.niceToHaves,
      version: template.version,
    }),
  });
}

async function executeUpdateJobTemplateLocationWorkMode(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "updateJobTemplateLocationWorkMode" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  return executeJobTemplateMutation({
    uow: input.uow,
    templateId: input.command.templateId,
    operationName: "updateJobTemplateLocationWorkMode",
    context: input.context,
    idempotency: input.idempotency,
    createId: input.createId,
    now: input.now,
    mutate: (template) =>
      updateJobTemplateLocationWorkMode({
        template,
        expectedVersion: input.command.expectedVersion,
        workMode: input.command.workMode,
        ...(input.command.location === undefined
          ? {}
          : { location: input.command.location }),
        ...(input.command.timezone === undefined
          ? {}
          : { timezone: input.command.timezone }),
        now: input.now,
      }),
    auditPayload: (template) => ({
      templateId: template.id,
      workMode: template.workMode,
      location: template.location,
      timezone: template.timezone,
      version: template.version,
    }),
  });
}

async function executeUpdateJobTemplateCompensation(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "updateJobTemplateCompensation" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  return executeJobTemplateMutation({
    uow: input.uow,
    templateId: input.command.templateId,
    operationName: "updateJobTemplateCompensation",
    context: input.context,
    idempotency: input.idempotency,
    createId: input.createId,
    now: input.now,
    mutate: (template) =>
      updateJobTemplateCompensation({
        template,
        expectedVersion: input.command.expectedVersion,
        currency: input.command.currency,
        salaryMin: input.command.salaryMin,
        salaryMax: input.command.salaryMax,
        payPeriod: input.command.payPeriod,
        ...(input.command.benefitsSummary === undefined
          ? {}
          : { benefitsSummary: input.command.benefitsSummary }),
        now: input.now,
      }),
    auditPayload: (template) => ({
      templateId: template.id,
      currency: template.currency,
      salaryMin: template.salaryMin,
      salaryMax: template.salaryMax,
      payPeriod: template.payPeriod,
      benefitsSummary: template.benefitsSummary,
      version: template.version,
    }),
  });
}

async function executeUpdateJobTemplateRequisition(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "updateJobTemplateRequisition" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  return executeJobTemplateMutation({
    uow: input.uow,
    templateId: input.command.templateId,
    operationName: "updateJobTemplateRequisition",
    context: input.context,
    idempotency: input.idempotency,
    createId: input.createId,
    now: input.now,
    mutate: (template) =>
      updateJobTemplateRequisition({
        template,
        expectedVersion: input.command.expectedVersion,
        businessJustification: input.command.businessJustification,
        targetHireDate: input.command.targetHireDate,
        costCenter: input.command.costCenter,
        now: input.now,
      }),
    auditPayload: (template) => ({
      templateId: template.id,
      businessJustification: template.businessJustification,
      targetHireDate: template.targetHireDate,
      costCenter: template.costCenter,
      version: template.version,
    }),
  });
}

async function executeUpdateJobTemplateHiringTeam(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "updateJobTemplateHiringTeam" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  return executeJobTemplateMutation({
    uow: input.uow,
    templateId: input.command.templateId,
    operationName: "updateJobTemplateHiringTeam",
    context: input.context,
    idempotency: input.idempotency,
    createId: input.createId,
    now: input.now,
    mutate: (template) =>
      updateJobTemplateHiringTeam({
        template,
        expectedVersion: input.command.expectedVersion,
        hiringManagerName: input.command.hiringManagerName,
        ...(input.command.backupRecruiterNote === undefined
          ? {}
          : { backupRecruiterNote: input.command.backupRecruiterNote }),
        now: input.now,
      }),
    auditPayload: (template) => ({
      templateId: template.id,
      hiringManagerName: template.hiringManagerName,
      backupRecruiterNote: template.backupRecruiterNote,
      version: template.version,
    }),
  });
}

async function executeUpdateJobTemplateCandidateForm(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "updateJobTemplateCandidateForm" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  return executeJobTemplateMutation({
    uow: input.uow,
    templateId: input.command.templateId,
    operationName: "updateJobTemplateCandidateForm",
    context: input.context,
    idempotency: input.idempotency,
    createId: input.createId,
    now: input.now,
    mutate: (template) =>
      updateJobTemplateCandidateForm({
        template,
        expectedVersion: input.command.expectedVersion,
        screeningQuestions: input.command.screeningQuestions,
        createId: input.createId,
        now: input.now,
      }),
    auditPayload: (template) => ({
      templateId: template.id,
      screeningQuestionCount: template.screeningQuestions.length,
      version: template.version,
    }),
  });
}

async function executeReconfigureJobTemplateHiringProcess(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "reconfigureJobTemplateHiringProcess" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  return executeJobTemplateMutation({
    uow: input.uow,
    templateId: input.command.templateId,
    operationName: "reconfigureJobTemplateHiringProcess",
    context: input.context,
    idempotency: input.idempotency,
    createId: input.createId,
    now: input.now,
    mutate: (template) =>
      reconfigureJobTemplateHiringProcess({
        template,
        expectedVersion: input.command.expectedVersion,
        stages: input.command.stages,
        createId: input.createId,
        now: input.now,
      }),
    auditPayload: (template) => ({
      templateId: template.id,
      stageCount: template.stages.length,
      version: template.version,
    }),
  });
}

async function executeReconfigureJobTemplateEvaluationRubric(input: {
  uow: UnitOfWork;
  command: Extract<
    Command,
    { type: "reconfigureJobTemplateEvaluationRubric" }
  >;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  return executeJobTemplateMutation({
    uow: input.uow,
    templateId: input.command.templateId,
    operationName: "reconfigureJobTemplateEvaluationRubric",
    context: input.context,
    idempotency: input.idempotency,
    createId: input.createId,
    now: input.now,
    mutate: (template) =>
      reconfigureJobTemplateEvaluationRubric({
        template,
        expectedVersion: input.command.expectedVersion,
        stages: input.command.stages,
        createId: input.createId,
        now: input.now,
      }),
    auditPayload: (template) => ({
      templateId: template.id,
      criterionCount: template.criteria.length,
      version: template.version,
    }),
  });
}

async function executeReconfigureHiringProcess(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "reconfigureHiringProcess" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const job = await input.uow.jobs.getForUpdate(input.command.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "reconfigureHiringProcess",
      code: "job_not_found",
      resources: [
        { resourceType: "job", resourceId: input.command.jobId },
      ],
      payload: {
        schemaName: "reconfigureHiringProcess",
        schemaVersion: OPERATION_VERSION,
        jobId: input.command.jobId,
      },
    });
  }

  const reconfigured = reconfigureHiringProcess({
    job,
    expectedVersion: input.command.expectedVersion,
    stages: input.command.stages,
    createId: input.createId,
    now: input.now,
  });
  if (!reconfigured.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "reconfigureHiringProcess",
      code: reconfigured.code,
      resources: [{ resourceType: "job", resourceId: job.id }],
      payload: {
        schemaName: "reconfigureHiringProcess",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
      },
    });
  }

  await input.uow.jobs.save(reconfigured.job);

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobRepresentation(reconfigured.job);
  await input.uow.audit.insert({
    operationId,
    operationName: "reconfigureHiringProcess",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [{ resourceType: "job", resourceId: reconfigured.job.id }],
    payload: {
      schemaName: "reconfigureHiringProcess",
      schemaVersion: OPERATION_VERSION,
      jobId: reconfigured.job.id,
      stageIds: reconfigured.job.stages.map((stage) => stage.id),
      version: reconfigured.job.version,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeReconfigureEvaluationRubric(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "reconfigureEvaluationRubric" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const job = await input.uow.jobs.getForUpdate(input.command.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "reconfigureEvaluationRubric",
      code: "job_not_found",
      resources: [
        { resourceType: "job", resourceId: input.command.jobId },
      ],
      payload: {
        schemaName: "reconfigureEvaluationRubric",
        schemaVersion: OPERATION_VERSION,
        jobId: input.command.jobId,
      },
    });
  }

  const reconfigured = reconfigureEvaluationRubric({
    job,
    expectedVersion: input.command.expectedVersion,
    stages: input.command.stages,
    createId: input.createId,
    now: input.now,
  });
  if (!reconfigured.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "reconfigureEvaluationRubric",
      code: reconfigured.code,
      resources: [{ resourceType: "job", resourceId: job.id }],
      payload: {
        schemaName: "reconfigureEvaluationRubric",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
      },
    });
  }

  await input.uow.jobs.save(reconfigured.job);

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobRepresentation(reconfigured.job);
  await input.uow.audit.insert({
    operationId,
    operationName: "reconfigureEvaluationRubric",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [{ resourceType: "job", resourceId: reconfigured.job.id }],
    payload: {
      schemaName: "reconfigureEvaluationRubric",
      schemaVersion: OPERATION_VERSION,
      jobId: reconfigured.job.id,
      criterionIds: reconfigured.job.criteria.map((criterion) => criterion.id),
      version: reconfigured.job.version,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeUpdateJobDetails(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "updateJobDetails" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const job = await input.uow.jobs.getForUpdate(input.command.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateJobDetails",
      code: "job_not_found",
      resources: [
        { resourceType: "job", resourceId: input.command.jobId },
      ],
      payload: {
        schemaName: "updateJobDetails",
        schemaVersion: OPERATION_VERSION,
        jobId: input.command.jobId,
      },
    });
  }

  const updated = updateJobDetails({
    job,
    expectedVersion: input.command.expectedVersion,
    ...(input.command.title === undefined
      ? {}
      : { title: input.command.title }),
    ...(input.command.description === undefined
      ? {}
      : { description: input.command.description }),
    now: input.now,
  });
  if (!updated.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateJobDetails",
      code: updated.code,
      resources: [{ resourceType: "job", resourceId: job.id }],
      payload: {
        schemaName: "updateJobDetails",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
      },
    });
  }

  await input.uow.jobs.save(updated.job);

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobRepresentation(updated.job);
  await input.uow.audit.insert({
    operationId,
    operationName: "updateJobDetails",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [{ resourceType: "job", resourceId: updated.job.id }],
    payload: {
      schemaName: "updateJobDetails",
      schemaVersion: OPERATION_VERSION,
      jobId: updated.job.id,
      title: updated.job.title,
      description: updated.job.description,
      version: updated.job.version,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeUpdateJobBasics(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "updateJobBasics" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const job = await input.uow.jobs.getForUpdate(input.command.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateJobBasics",
      code: "job_not_found",
      resources: [
        { resourceType: "job", resourceId: input.command.jobId },
      ],
      payload: {
        schemaName: "updateJobBasics",
        schemaVersion: OPERATION_VERSION,
        jobId: input.command.jobId,
      },
    });
  }

  const updated = updateJobBasics({
    job,
    expectedVersion: input.command.expectedVersion,
    title: input.command.title,
    department: input.command.department,
    employmentType: input.command.employmentType,
    seniority: input.command.seniority,
    headcount: input.command.headcount,
    now: input.now,
  });
  if (!updated.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateJobBasics",
      code: updated.code,
      resources: [{ resourceType: "job", resourceId: job.id }],
      payload: {
        schemaName: "updateJobBasics",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
      },
    });
  }

  await input.uow.jobs.save(updated.job);

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobRepresentation(updated.job);
  await input.uow.audit.insert({
    operationId,
    operationName: "updateJobBasics",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [{ resourceType: "job", resourceId: updated.job.id }],
    payload: {
      schemaName: "updateJobBasics",
      schemaVersion: OPERATION_VERSION,
      jobId: updated.job.id,
      title: updated.job.title,
      department: updated.job.department,
      employmentType: updated.job.employmentType,
      seniority: updated.job.seniority,
      headcount: updated.job.headcount,
      version: updated.job.version,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeUpdateJobRoleDetails(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "updateJobRoleDetails" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const job = await input.uow.jobs.getForUpdate(input.command.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateJobRoleDetails",
      code: "job_not_found",
      resources: [
        { resourceType: "job", resourceId: input.command.jobId },
      ],
      payload: {
        schemaName: "updateJobRoleDetails",
        schemaVersion: OPERATION_VERSION,
        jobId: input.command.jobId,
      },
    });
  }

  const updated = updateJobRoleDetails({
    job,
    expectedVersion: input.command.expectedVersion,
    description: input.command.description,
    responsibilities: input.command.responsibilities,
    requirements: input.command.requirements,
    ...(input.command.niceToHaves === undefined
      ? {}
      : { niceToHaves: input.command.niceToHaves }),
    now: input.now,
  });
  if (!updated.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateJobRoleDetails",
      code: updated.code,
      resources: [{ resourceType: "job", resourceId: job.id }],
      payload: {
        schemaName: "updateJobRoleDetails",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
      },
    });
  }

  await input.uow.jobs.save(updated.job);

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobRepresentation(updated.job);
  await input.uow.audit.insert({
    operationId,
    operationName: "updateJobRoleDetails",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [{ resourceType: "job", resourceId: updated.job.id }],
    payload: {
      schemaName: "updateJobRoleDetails",
      schemaVersion: OPERATION_VERSION,
      jobId: updated.job.id,
      description: updated.job.description,
      responsibilities: updated.job.responsibilities,
      requirements: updated.job.requirements,
      niceToHaves: updated.job.niceToHaves,
      version: updated.job.version,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeUpdateJobLocationWorkMode(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "updateJobLocationWorkMode" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const job = await input.uow.jobs.getForUpdate(input.command.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateJobLocationWorkMode",
      code: "job_not_found",
      resources: [
        { resourceType: "job", resourceId: input.command.jobId },
      ],
      payload: {
        schemaName: "updateJobLocationWorkMode",
        schemaVersion: OPERATION_VERSION,
        jobId: input.command.jobId,
      },
    });
  }

  const updated = updateJobLocationWorkMode({
    job,
    expectedVersion: input.command.expectedVersion,
    workMode: input.command.workMode,
    ...(input.command.location === undefined
      ? {}
      : { location: input.command.location }),
    ...(input.command.timezone === undefined
      ? {}
      : { timezone: input.command.timezone }),
    now: input.now,
  });
  if (!updated.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateJobLocationWorkMode",
      code: updated.code,
      resources: [{ resourceType: "job", resourceId: job.id }],
      payload: {
        schemaName: "updateJobLocationWorkMode",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
      },
    });
  }

  await input.uow.jobs.save(updated.job);

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobRepresentation(updated.job);
  await input.uow.audit.insert({
    operationId,
    operationName: "updateJobLocationWorkMode",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [{ resourceType: "job", resourceId: updated.job.id }],
    payload: {
      schemaName: "updateJobLocationWorkMode",
      schemaVersion: OPERATION_VERSION,
      jobId: updated.job.id,
      workMode: updated.job.workMode,
      location: updated.job.location,
      timezone: updated.job.timezone,
      version: updated.job.version,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeUpdateJobCompensation(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "updateJobCompensation" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const job = await input.uow.jobs.getForUpdate(input.command.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateJobCompensation",
      code: "job_not_found",
      resources: [
        { resourceType: "job", resourceId: input.command.jobId },
      ],
      payload: {
        schemaName: "updateJobCompensation",
        schemaVersion: OPERATION_VERSION,
        jobId: input.command.jobId,
      },
    });
  }

  const updated = updateJobCompensation({
    job,
    expectedVersion: input.command.expectedVersion,
    currency: input.command.currency,
    salaryMin: input.command.salaryMin,
    salaryMax: input.command.salaryMax,
    payPeriod: input.command.payPeriod,
    ...(input.command.benefitsSummary === undefined
      ? {}
      : { benefitsSummary: input.command.benefitsSummary }),
    now: input.now,
  });
  if (!updated.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateJobCompensation",
      code: updated.code,
      resources: [{ resourceType: "job", resourceId: job.id }],
      payload: {
        schemaName: "updateJobCompensation",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
      },
    });
  }

  await input.uow.jobs.save(updated.job);

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobRepresentation(updated.job);
  await input.uow.audit.insert({
    operationId,
    operationName: "updateJobCompensation",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [{ resourceType: "job", resourceId: updated.job.id }],
    payload: {
      schemaName: "updateJobCompensation",
      schemaVersion: OPERATION_VERSION,
      jobId: updated.job.id,
      currency: updated.job.currency,
      salaryMin: updated.job.salaryMin,
      salaryMax: updated.job.salaryMax,
      payPeriod: updated.job.payPeriod,
      benefitsSummary: updated.job.benefitsSummary,
      version: updated.job.version,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeUpdateJobRequisition(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "updateJobRequisition" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const job = await input.uow.jobs.getForUpdate(input.command.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateJobRequisition",
      code: "job_not_found",
      resources: [
        { resourceType: "job", resourceId: input.command.jobId },
      ],
      payload: {
        schemaName: "updateJobRequisition",
        schemaVersion: OPERATION_VERSION,
        jobId: input.command.jobId,
      },
    });
  }

  const updated = updateJobRequisition({
    job,
    expectedVersion: input.command.expectedVersion,
    businessJustification: input.command.businessJustification,
    targetHireDate: input.command.targetHireDate,
    costCenter: input.command.costCenter,
    now: input.now,
  });
  if (!updated.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateJobRequisition",
      code: updated.code,
      resources: [{ resourceType: "job", resourceId: job.id }],
      payload: {
        schemaName: "updateJobRequisition",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
      },
    });
  }

  await input.uow.jobs.save(updated.job);

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobRepresentation(updated.job);
  await input.uow.audit.insert({
    operationId,
    operationName: "updateJobRequisition",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [{ resourceType: "job", resourceId: updated.job.id }],
    payload: {
      schemaName: "updateJobRequisition",
      schemaVersion: OPERATION_VERSION,
      jobId: updated.job.id,
      businessJustification: updated.job.businessJustification,
      targetHireDate: updated.job.targetHireDate,
      costCenter: updated.job.costCenter,
      version: updated.job.version,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeUpdateJobHiringTeam(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "updateJobHiringTeam" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const job = await input.uow.jobs.getForUpdate(input.command.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateJobHiringTeam",
      code: "job_not_found",
      resources: [
        { resourceType: "job", resourceId: input.command.jobId },
      ],
      payload: {
        schemaName: "updateJobHiringTeam",
        schemaVersion: OPERATION_VERSION,
        jobId: input.command.jobId,
      },
    });
  }

  const updated = updateJobHiringTeam({
    job,
    expectedVersion: input.command.expectedVersion,
    hiringManagerName: input.command.hiringManagerName,
    ...(input.command.backupRecruiterNote === undefined
      ? {}
      : { backupRecruiterNote: input.command.backupRecruiterNote }),
    now: input.now,
  });
  if (!updated.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateJobHiringTeam",
      code: updated.code,
      resources: [{ resourceType: "job", resourceId: job.id }],
      payload: {
        schemaName: "updateJobHiringTeam",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
      },
    });
  }

  await input.uow.jobs.save(updated.job);

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobRepresentation(updated.job);
  await input.uow.audit.insert({
    operationId,
    operationName: "updateJobHiringTeam",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [{ resourceType: "job", resourceId: updated.job.id }],
    payload: {
      schemaName: "updateJobHiringTeam",
      schemaVersion: OPERATION_VERSION,
      jobId: updated.job.id,
      hiringManagerName: updated.job.hiringManagerName,
      backupRecruiterNote: updated.job.backupRecruiterNote,
      version: updated.job.version,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeUpdateJobCandidateForm(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "updateJobCandidateForm" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const job = await input.uow.jobs.getForUpdate(input.command.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateJobCandidateForm",
      code: "job_not_found",
      resources: [
        { resourceType: "job", resourceId: input.command.jobId },
      ],
      payload: {
        schemaName: "updateJobCandidateForm",
        schemaVersion: OPERATION_VERSION,
        jobId: input.command.jobId,
      },
    });
  }

  const updated = updateJobCandidateForm({
    job,
    expectedVersion: input.command.expectedVersion,
    screeningQuestions: input.command.screeningQuestions,
    createId: input.createId,
    now: input.now,
  });
  if (!updated.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateJobCandidateForm",
      code: updated.code,
      resources: [{ resourceType: "job", resourceId: job.id }],
      payload: {
        schemaName: "updateJobCandidateForm",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
      },
    });
  }

  await input.uow.jobs.save(updated.job);

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobRepresentation(updated.job);
  await input.uow.audit.insert({
    operationId,
    operationName: "updateJobCandidateForm",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [{ resourceType: "job", resourceId: updated.job.id }],
    payload: {
      schemaName: "updateJobCandidateForm",
      schemaVersion: OPERATION_VERSION,
      jobId: updated.job.id,
      screeningQuestions: updated.job.screeningQuestions.map(
        toScreeningQuestionRepresentation,
      ),
      version: updated.job.version,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeJobStatusTransition(input: {
  uow: UnitOfWork;
  command:
    | Extract<Command, { type: "openJob" }>
    | Extract<Command, { type: "closeJob" }>
    | Extract<Command, { type: "reopenJob" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
  operationName: "openJob" | "closeJob" | "reopenJob";
  transition: (args: {
    job: Job;
    expectedVersion: number;
    now: () => Date;
  }) =>
    | { ok: true; job: Job }
    | {
        ok: false;
        code:
          | "version_conflict"
          | "invalid_status_transition"
          | "job_incomplete"
          | "past_target_hire_date";
      };
}): Promise<ExecuteResult> {
  const job = await input.uow.jobs.getForUpdate(input.command.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: input.operationName,
      code: "job_not_found",
      resources: [
        { resourceType: "job", resourceId: input.command.jobId },
      ],
      payload: {
        schemaName: input.operationName,
        schemaVersion: OPERATION_VERSION,
        jobId: input.command.jobId,
      },
    });
  }

  const transitioned = input.transition({
    job,
    expectedVersion: input.command.expectedVersion,
    now: input.now,
  });
  if (!transitioned.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: input.operationName,
      code: transitioned.code,
      resources: [{ resourceType: "job", resourceId: job.id }],
      payload: {
        schemaName: input.operationName,
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
        fromStatus: job.status,
      },
    });
  }

  await input.uow.jobs.save(transitioned.job);

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toJobRepresentation(transitioned.job);
  await input.uow.audit.insert({
    operationId,
    operationName: input.operationName,
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [{ resourceType: "job", resourceId: transitioned.job.id }],
    payload: {
      schemaName: input.operationName,
      schemaVersion: OPERATION_VERSION,
      jobId: transitioned.job.id,
      status: transitioned.job.status,
      version: transitioned.job.version,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeCreateCandidate(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "createCandidate" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const created = createCandidate({
    name: input.command.name,
    email: input.command.email,
    createId: input.createId,
    now: input.now,
  });
  if (!created.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createCandidate",
      code: created.code,
      resources: [],
      payload: {
        schemaName: "createCandidate",
        schemaVersion: OPERATION_VERSION,
      },
    });
  }

  const write = await input.uow.candidates.insert(created.candidate);
  if (!write.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createCandidate",
      code: write.code,
      resources: [],
      payload: {
        schemaName: "createCandidate",
        schemaVersion: OPERATION_VERSION,
      },
    });
  }

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toCandidateRepresentation(created.candidate);

  await input.uow.audit.insert({
    operationId,
    operationName: "createCandidate",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [{ resourceType: "candidate", resourceId: created.candidate.id }],
    payload: {
      schemaName: "createCandidate",
      schemaVersion: OPERATION_VERSION,
      candidateId: created.candidate.id,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeUpdateCandidate(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "updateCandidate" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const candidate = await input.uow.candidates.getForUpdate(
    input.command.candidateId,
  );
  if (candidate === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateCandidate",
      code: "candidate_not_found",
      resources: [
        { resourceType: "candidate", resourceId: input.command.candidateId },
      ],
      payload: {
        schemaName: "updateCandidate",
        schemaVersion: OPERATION_VERSION,
        candidateId: input.command.candidateId,
      },
    });
  }

  const updated = updateCandidate({
    candidate,
    expectedVersion: input.command.expectedVersion,
    ...(input.command.name === undefined ? {} : { name: input.command.name }),
    ...(input.command.email === undefined
      ? {}
      : { email: input.command.email }),
    now: input.now,
  });
  if (!updated.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateCandidate",
      code: updated.code,
      resources: [{ resourceType: "candidate", resourceId: candidate.id }],
      payload: {
        schemaName: "updateCandidate",
        schemaVersion: OPERATION_VERSION,
        candidateId: candidate.id,
      },
    });
  }

  const write = await input.uow.candidates.save(updated.candidate);
  if (!write.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "updateCandidate",
      code: write.code,
      resources: [{ resourceType: "candidate", resourceId: candidate.id }],
      payload: {
        schemaName: "updateCandidate",
        schemaVersion: OPERATION_VERSION,
        candidateId: candidate.id,
      },
    });
  }

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toCandidateRepresentation(updated.candidate);
  await input.uow.audit.insert({
    operationId,
    operationName: "updateCandidate",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [{ resourceType: "candidate", resourceId: updated.candidate.id }],
    payload: {
      schemaName: "updateCandidate",
      schemaVersion: OPERATION_VERSION,
      candidateId: updated.candidate.id,
      version: updated.candidate.version,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeCreateApplication(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "createApplication" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const job = await input.uow.jobs.getForUpdate(input.command.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createApplication",
      code: "job_not_found",
      resources: [{ resourceType: "job", resourceId: input.command.jobId }],
      payload: {
        schemaName: "createApplication",
        schemaVersion: OPERATION_VERSION,
        jobId: input.command.jobId,
        candidateId: input.command.candidateId,
      },
    });
  }

  const candidate = await input.uow.candidates.getForUpdate(
    input.command.candidateId,
  );
  if (candidate === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createApplication",
      code: "candidate_not_found",
      resources: [
        { resourceType: "job", resourceId: job.id },
        { resourceType: "candidate", resourceId: input.command.candidateId },
      ],
      payload: {
        schemaName: "createApplication",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
        candidateId: input.command.candidateId,
      },
    });
  }

  const existing = await input.uow.applications.findByCandidateAndJob(
    candidate.id,
    job.id,
  );

  const created = createApplication({
    candidateId: candidate.id,
    job,
    resumeSnapshot: input.command.resumeSnapshot,
    screeningAnswers: input.command.screeningAnswers,
    hasExistingApplication: existing !== null,
    actorId: input.context.actor.id,
    createId: input.createId,
    now: input.now,
  });
  if (!created.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createApplication",
      code: created.code,
      resources: [
        { resourceType: "job", resourceId: job.id },
        { resourceType: "candidate", resourceId: candidate.id },
      ],
      payload: {
        schemaName: "createApplication",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
        candidateId: candidate.id,
      },
    });
  }

  const write = await input.uow.applications.insert(created.application);
  if (!write.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createApplication",
      code: write.code,
      resources: [
        { resourceType: "job", resourceId: job.id },
        { resourceType: "candidate", resourceId: candidate.id },
      ],
      payload: {
        schemaName: "createApplication",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
        candidateId: candidate.id,
      },
    });
  }

  if (created.decision !== null) {
    await input.uow.applications.insertDecision(created.decision);
  }

  if (created.job.version !== job.version) {
    await input.uow.jobs.save(created.job);
  }

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toApplicationRepresentation(created.application);

  await input.uow.audit.insert({
    operationId,
    operationName: "createApplication",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [
      { resourceType: "application", resourceId: created.application.id },
      { resourceType: "job", resourceId: job.id },
      { resourceType: "candidate", resourceId: candidate.id },
    ],
    payload: {
      schemaName: "createApplication",
      schemaVersion: OPERATION_VERSION,
      applicationId: created.application.id,
      jobId: job.id,
      candidateId: candidate.id,
      currentStageId: created.application.currentStageId,
      jobVersion: created.job.version,
      configurationFrozen: created.job.configurationFrozenAt !== null,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeCreateCandidateApplication(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "createCandidateApplication" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const storedSession = await input.uow.candidateAccess.findSessionByTokenHash(
    hashToken(input.command.sessionToken),
  );
  const resolved = resolveAccessSession({
    session: storedSession,
    now: input.now,
  });
  if (!resolved.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createCandidateApplication",
      code: resolved.code,
      resources:
        resolved.session === null
          ? [{ resourceType: "job", resourceId: input.command.jobId }]
          : [
              {
                resourceType: "candidate_access_session",
                resourceId: resolved.session.id,
              },
              { resourceType: "job", resourceId: input.command.jobId },
            ],
      payload: {
        schemaName: "createCandidateApplication",
        schemaVersion: OPERATION_VERSION,
        jobId: input.command.jobId,
      },
    });
  }

  const job = await input.uow.jobs.getForUpdate(input.command.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createCandidateApplication",
      code: "job_not_found",
      resources: [
        {
          resourceType: "candidate_access_session",
          resourceId: resolved.session.id,
        },
        { resourceType: "job", resourceId: input.command.jobId },
        {
          resourceType: "candidate",
          resourceId: resolved.session.candidateId,
        },
      ],
      payload: {
        schemaName: "createCandidateApplication",
        schemaVersion: OPERATION_VERSION,
        jobId: input.command.jobId,
        candidateId: resolved.session.candidateId,
      },
    });
  }

  const candidate = await input.uow.candidates.getForUpdate(
    resolved.session.candidateId,
  );
  if (candidate === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createCandidateApplication",
      code: "candidate_not_found",
      resources: [
        {
          resourceType: "candidate_access_session",
          resourceId: resolved.session.id,
        },
        { resourceType: "job", resourceId: job.id },
        {
          resourceType: "candidate",
          resourceId: resolved.session.candidateId,
        },
      ],
      payload: {
        schemaName: "createCandidateApplication",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
        candidateId: resolved.session.candidateId,
      },
    });
  }

  const existing = await input.uow.applications.findByCandidateAndJob(
    candidate.id,
    job.id,
  );

  const created = createApplication({
    candidateId: candidate.id,
    job,
    resumeSnapshot: input.command.resumeSnapshot,
    screeningAnswers: input.command.screeningAnswers,
    hasExistingApplication: existing !== null,
    actorId: input.context.actor.id,
    createId: input.createId,
    now: input.now,
  });
  if (!created.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createCandidateApplication",
      code: created.code,
      resources: [
        {
          resourceType: "candidate_access_session",
          resourceId: resolved.session.id,
        },
        { resourceType: "job", resourceId: job.id },
        { resourceType: "candidate", resourceId: candidate.id },
      ],
      payload: {
        schemaName: "createCandidateApplication",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
        candidateId: candidate.id,
      },
    });
  }

  const write = await input.uow.applications.insert(created.application);
  if (!write.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "createCandidateApplication",
      code: write.code,
      resources: [
        {
          resourceType: "candidate_access_session",
          resourceId: resolved.session.id,
        },
        { resourceType: "job", resourceId: job.id },
        { resourceType: "candidate", resourceId: candidate.id },
      ],
      payload: {
        schemaName: "createCandidateApplication",
        schemaVersion: OPERATION_VERSION,
        jobId: job.id,
        candidateId: candidate.id,
      },
    });
  }

  if (created.decision !== null) {
    await input.uow.applications.insertDecision(created.decision);
  }

  if (created.job.version !== job.version) {
    await input.uow.jobs.save(created.job);
  }

  const operationId = input.createId();
  const occurredAt = input.now();
  const screeningKnockout =
    created.decision !== null &&
    created.decision.kind === "screening_knockout";
  const value = toCandidateApplicationRepresentation({
    application: created.application,
    jobTitle: job.title,
    screeningKnockout,
  });

  await input.uow.audit.insert({
    operationId,
    operationName: "createCandidateApplication",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [
      { resourceType: "application", resourceId: created.application.id },
      { resourceType: "job", resourceId: job.id },
      { resourceType: "candidate", resourceId: candidate.id },
      {
        resourceType: "candidate_access_session",
        resourceId: resolved.session.id,
      },
    ],
    payload: {
      schemaName: "createCandidateApplication",
      schemaVersion: OPERATION_VERSION,
      applicationId: created.application.id,
      jobId: job.id,
      candidateId: candidate.id,
      currentStageId: created.application.currentStageId,
      jobVersion: created.job.version,
      configurationFrozen: created.job.configurationFrozenAt !== null,
      screeningKnockout,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeMoveApplication(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "moveApplication" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const peeked = await input.uow.applications.get(input.command.applicationId);
  if (peeked === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "moveApplication",
      code: "application_not_found",
      resources: [
        {
          resourceType: "application",
          resourceId: input.command.applicationId,
        },
      ],
      payload: {
        schemaName: "moveApplication",
        schemaVersion: OPERATION_VERSION,
        applicationId: input.command.applicationId,
      },
    });
  }

  const job = await input.uow.jobs.getForUpdate(peeked.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "moveApplication",
      code: "job_not_found",
      resources: [
        { resourceType: "application", resourceId: peeked.id },
        { resourceType: "job", resourceId: peeked.jobId },
      ],
      payload: {
        schemaName: "moveApplication",
        schemaVersion: OPERATION_VERSION,
        applicationId: peeked.id,
        jobId: peeked.jobId,
      },
    });
  }

  const application = await input.uow.applications.getForUpdate(
    input.command.applicationId,
  );
  if (application === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "moveApplication",
      code: "application_not_found",
      resources: [
        {
          resourceType: "application",
          resourceId: input.command.applicationId,
        },
        { resourceType: "job", resourceId: job.id },
      ],
      payload: {
        schemaName: "moveApplication",
        schemaVersion: OPERATION_VERSION,
        applicationId: input.command.applicationId,
        jobId: job.id,
      },
    });
  }

  const citedEvaluationIds = input.command.citedEvaluationIds ?? [];
  if (citedEvaluationIds.length > 0) {
    const belonging =
      await input.uow.applications.filterEvaluationIdsForApplication(
        application.id,
        citedEvaluationIds,
      );
    if (belonging.length !== citedEvaluationIds.length) {
      return persistRejection({
        uow: input.uow,
        context: input.context,
        idempotency: input.idempotency,
        createId: input.createId,
        now: input.now,
        operationName: "moveApplication",
        code: "cited_evaluation_not_found",
        resources: [
          { resourceType: "application", resourceId: application.id },
          { resourceType: "job", resourceId: job.id },
        ],
        payload: {
          schemaName: "moveApplication",
          schemaVersion: OPERATION_VERSION,
          applicationId: application.id,
          jobId: job.id,
          targetStageId: input.command.stageId,
        },
      });
    }
  }

  const moved = moveApplication({
    application,
    stages: job.stages,
    targetStageId: input.command.stageId,
    justification: input.command.justification,
    expectedVersion: input.command.expectedVersion,
    actorId: input.context.actor.id,
    citedEvaluationIds,
    createId: input.createId,
    now: input.now,
  });
  if (!moved.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "moveApplication",
      code: moved.code,
      resources: [
        { resourceType: "application", resourceId: application.id },
        { resourceType: "job", resourceId: job.id },
      ],
      payload: {
        schemaName: "moveApplication",
        schemaVersion: OPERATION_VERSION,
        applicationId: application.id,
        jobId: job.id,
        targetStageId: input.command.stageId,
      },
    });
  }

  await input.uow.applications.save(moved.application);
  await input.uow.applications.insertStageTransition({
    transition: moved.stageTransition,
    jobId: job.id,
  });
  await input.uow.applications.insertDecision(moved.decision);

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toMoveApplicationRepresentation(moved);

  await input.uow.audit.insert({
    operationId,
    operationName: "moveApplication",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [
      { resourceType: "application", resourceId: application.id },
      { resourceType: "job", resourceId: job.id },
      {
        resourceType: "stage_transition",
        resourceId: moved.stageTransition.id,
      },
      {
        resourceType: "application_decision",
        resourceId: moved.decision.id,
      },
    ],
    payload: {
      schemaName: "moveApplication",
      schemaVersion: OPERATION_VERSION,
      applicationId: application.id,
      jobId: job.id,
      fromStageId: moved.stageTransition.fromStageId,
      toStageId: moved.stageTransition.toStageId,
      stageTransitionId: moved.stageTransition.id,
      decisionId: moved.decision.id,
      citedEvaluationCount: citedEvaluationIds.length,
      applicationVersion: moved.application.version,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeChangeApplicationStatus(input: {
  uow: UnitOfWork;
  command:
    | Extract<Command, { type: "hireApplication" }>
    | Extract<Command, { type: "rejectApplication" }>
    | Extract<Command, { type: "withdrawApplication" }>
    | Extract<Command, { type: "reopenApplication" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
  operationName:
    | "hireApplication"
    | "rejectApplication"
    | "withdrawApplication"
    | "reopenApplication";
  toStatus: "hired" | "rejected" | "withdrawn" | "active";
  transition: (args: {
    application: Application;
    justification: string | undefined;
    expectedVersion: number;
    actorId: string;
    citedEvaluationIds: readonly string[];
    createId: () => string;
    now: () => Date;
  }) => ChangeApplicationStatusResult;
}): Promise<ExecuteResult> {
  const peeked = await input.uow.applications.get(input.command.applicationId);
  if (peeked === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: input.operationName,
      code: "application_not_found",
      resources: [
        {
          resourceType: "application",
          resourceId: input.command.applicationId,
        },
      ],
      payload: {
        schemaName: input.operationName,
        schemaVersion: OPERATION_VERSION,
        applicationId: input.command.applicationId,
      },
    });
  }

  const application = await input.uow.applications.getForUpdate(
    input.command.applicationId,
  );
  if (application === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: input.operationName,
      code: "application_not_found",
      resources: [
        {
          resourceType: "application",
          resourceId: input.command.applicationId,
        },
      ],
      payload: {
        schemaName: input.operationName,
        schemaVersion: OPERATION_VERSION,
        applicationId: input.command.applicationId,
      },
    });
  }

  const citedEvaluationIds = input.command.citedEvaluationIds ?? [];
  if (citedEvaluationIds.length > 0) {
    const belonging =
      await input.uow.applications.filterEvaluationIdsForApplication(
        application.id,
        citedEvaluationIds,
      );
    if (belonging.length !== citedEvaluationIds.length) {
      return persistRejection({
        uow: input.uow,
        context: input.context,
        idempotency: input.idempotency,
        createId: input.createId,
        now: input.now,
        operationName: input.operationName,
        code: "cited_evaluation_not_found",
        resources: [
          { resourceType: "application", resourceId: application.id },
          { resourceType: "job", resourceId: application.jobId },
        ],
        payload: {
          schemaName: input.operationName,
          schemaVersion: OPERATION_VERSION,
          applicationId: application.id,
          jobId: application.jobId,
        },
      });
    }
  }

  const changed = input.transition({
    application,
    justification: input.command.justification,
    expectedVersion: input.command.expectedVersion,
    actorId: input.context.actor.id,
    citedEvaluationIds,
    createId: input.createId,
    now: input.now,
  });
  if (!changed.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: input.operationName,
      code: changed.code,
      resources: [
        { resourceType: "application", resourceId: application.id },
        { resourceType: "job", resourceId: application.jobId },
      ],
      payload: {
        schemaName: input.operationName,
        schemaVersion: OPERATION_VERSION,
        applicationId: application.id,
        jobId: application.jobId,
      },
    });
  }

  await input.uow.applications.save(changed.application);
  await input.uow.applications.insertDecision(changed.decision);

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toApplicationStatusChangeRepresentation(changed);

  await input.uow.audit.insert({
    operationId,
    operationName: input.operationName,
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [
      { resourceType: "application", resourceId: application.id },
      { resourceType: "job", resourceId: application.jobId },
      {
        resourceType: "application_decision",
        resourceId: changed.decision.id,
      },
    ],
    payload: {
      schemaName: input.operationName,
      schemaVersion: OPERATION_VERSION,
      applicationId: application.id,
      jobId: application.jobId,
      fromStatus: application.status,
      toStatus: input.toStatus,
      decisionId: changed.decision.id,
      citedEvaluationCount: citedEvaluationIds.length,
      applicationVersion: changed.application.version,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeSubmitEvaluation(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "submitEvaluation" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const peeked = await input.uow.applications.get(input.command.applicationId);
  if (peeked === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "submitEvaluation",
      code: "application_not_found",
      resources: [
        {
          resourceType: "application",
          resourceId: input.command.applicationId,
        },
      ],
      payload: {
        schemaName: "submitEvaluation",
        schemaVersion: OPERATION_VERSION,
        applicationId: input.command.applicationId,
      },
    });
  }

  const job = await input.uow.jobs.getForUpdate(peeked.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "submitEvaluation",
      code: "job_not_found",
      resources: [
        { resourceType: "application", resourceId: peeked.id },
        { resourceType: "job", resourceId: peeked.jobId },
      ],
      payload: {
        schemaName: "submitEvaluation",
        schemaVersion: OPERATION_VERSION,
        applicationId: peeked.id,
        jobId: peeked.jobId,
      },
    });
  }

  const application = await input.uow.applications.getForUpdate(
    input.command.applicationId,
  );
  if (application === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "submitEvaluation",
      code: "application_not_found",
      resources: [
        {
          resourceType: "application",
          resourceId: input.command.applicationId,
        },
        { resourceType: "job", resourceId: job.id },
      ],
      payload: {
        schemaName: "submitEvaluation",
        schemaVersion: OPERATION_VERSION,
        applicationId: input.command.applicationId,
        jobId: job.id,
      },
    });
  }

  let supersedes = undefined;
  if (input.command.supersedesEvaluationId !== undefined) {
    const predecessor = await input.uow.applications.getEvaluation(
      input.command.supersedesEvaluationId,
    );
    if (predecessor === null) {
      return persistRejection({
        uow: input.uow,
        context: input.context,
        idempotency: input.idempotency,
        createId: input.createId,
        now: input.now,
        operationName: "submitEvaluation",
        code: "supersede_not_found",
        resources: [
          { resourceType: "application", resourceId: application.id },
          { resourceType: "job", resourceId: job.id },
        ],
        payload: {
          schemaName: "submitEvaluation",
          schemaVersion: OPERATION_VERSION,
          applicationId: application.id,
          jobId: job.id,
          supersedesEvaluationId: input.command.supersedesEvaluationId,
        },
      });
    }
    supersedes = predecessor;
  }

  const predecessorAlreadySuperseded =
    supersedes === undefined
      ? false
      : await input.uow.applications.hasEvaluationSuccessor(supersedes.id);

  const stageCriteria = job.criteria.filter(
    (criterion) => criterion.stageId === application.currentStageId,
  );

  const submitted = submitEvaluation({
    application,
    expectedVersion: input.command.expectedVersion,
    stageCriteria,
    recommendation: input.command.recommendation,
    responses: input.command.responses,
    actorId: input.context.delegatedRecruiterId ?? input.context.actor.id,
    ...(supersedes === undefined ? {} : { supersedes }),
    predecessorAlreadySuperseded,
    createId: input.createId,
    now: input.now,
  });
  if (!submitted.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "submitEvaluation",
      code: submitted.code,
      resources: [
        { resourceType: "application", resourceId: application.id },
        { resourceType: "job", resourceId: job.id },
      ],
      payload: {
        schemaName: "submitEvaluation",
        schemaVersion: OPERATION_VERSION,
        applicationId: application.id,
        jobId: job.id,
        stageId: application.currentStageId,
        ...(input.command.supersedesEvaluationId === undefined
          ? {}
          : {
              supersedesEvaluationId: input.command.supersedesEvaluationId,
            }),
      },
    });
  }

  const inserted = await input.uow.applications.insertEvaluation(
    submitted.evaluation,
  );
  if (!inserted.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "submitEvaluation",
      code: inserted.code,
      resources: [
        { resourceType: "application", resourceId: application.id },
        { resourceType: "job", resourceId: job.id },
      ],
      payload: {
        schemaName: "submitEvaluation",
        schemaVersion: OPERATION_VERSION,
        applicationId: application.id,
        jobId: job.id,
        stageId: application.currentStageId,
        supersedesEvaluationId: submitted.evaluation.supersedesEvaluationId,
      },
    });
  }

  const operationId = input.createId();
  const occurredAt = input.now();
  const value = toEvaluationRepresentation({
    evaluation: submitted.evaluation,
    application: submitted.application,
  });

  await input.uow.audit.insert({
    operationId,
    operationName: "submitEvaluation",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [
      { resourceType: "application", resourceId: application.id },
      { resourceType: "job", resourceId: job.id },
      { resourceType: "evaluation", resourceId: submitted.evaluation.id },
    ],
    payload: {
      schemaName: "submitEvaluation",
      schemaVersion: OPERATION_VERSION,
      evaluationId: submitted.evaluation.id,
      applicationId: application.id,
      jobId: job.id,
      stageId: submitted.evaluation.stageId,
      recommendation: submitted.evaluation.recommendation,
      responseCount: submitted.evaluation.responses.length,
      applicationVersion: application.version,
      supersedesEvaluationId: submitted.evaluation.supersedesEvaluationId,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeRecordInterview(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "recordInterview" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const peeked = await input.uow.applications.get(input.command.applicationId);
  if (peeked === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "recordInterview",
      code: "application_not_found",
      resources: [
        {
          resourceType: "application",
          resourceId: input.command.applicationId,
        },
      ],
      payload: {
        schemaName: "recordInterview",
        schemaVersion: OPERATION_VERSION,
        applicationId: input.command.applicationId,
      },
    });
  }

  const job = await input.uow.jobs.getForUpdate(peeked.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "recordInterview",
      code: "job_not_found",
      resources: [
        { resourceType: "application", resourceId: peeked.id },
        { resourceType: "job", resourceId: peeked.jobId },
      ],
      payload: {
        schemaName: "recordInterview",
        schemaVersion: OPERATION_VERSION,
        applicationId: peeked.id,
        jobId: peeked.jobId,
      },
    });
  }

  const application = await input.uow.applications.getForUpdate(
    input.command.applicationId,
  );
  if (application === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "recordInterview",
      code: "application_not_found",
      resources: [
        {
          resourceType: "application",
          resourceId: input.command.applicationId,
        },
        { resourceType: "job", resourceId: job.id },
      ],
      payload: {
        schemaName: "recordInterview",
        schemaVersion: OPERATION_VERSION,
        applicationId: input.command.applicationId,
        jobId: job.id,
      },
    });
  }

  const occurredAt = new Date(input.command.occurredAt);
  if (Number.isNaN(occurredAt.getTime())) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "recordInterview",
      code: "invalid_input",
      resources: [
        { resourceType: "application", resourceId: application.id },
        { resourceType: "job", resourceId: job.id },
      ],
      payload: {
        schemaName: "recordInterview",
        schemaVersion: OPERATION_VERSION,
        applicationId: application.id,
        jobId: job.id,
        stageId: input.command.stageId,
      },
    });
  }

  const participantActorIds = [
    ...new Set(
      input.command.participants.flatMap((participant) =>
        participant.actorId === undefined ? [] : [participant.actorId],
      ),
    ),
  ];
  const knownRecruiterIds = new Set(
    await input.uow.applications.filterRecruiterIds(participantActorIds),
  );

  const recorded = recordInterview({
    application,
    expectedVersion: input.command.expectedVersion,
    stages: job.stages,
    stageId: input.command.stageId,
    summary: input.command.summary,
    occurredAt,
    participants: input.command.participants.map((participant) => ({
      name: participant.name,
      role: participant.role,
      actorId: participant.actorId ?? null,
    })),
    knownRecruiterIds,
    actorId: input.context.actor.id,
    createId: input.createId,
    now: input.now,
  });
  if (!recorded.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "recordInterview",
      code: recorded.code,
      resources: [
        { resourceType: "application", resourceId: application.id },
        { resourceType: "job", resourceId: job.id },
      ],
      payload: {
        schemaName: "recordInterview",
        schemaVersion: OPERATION_VERSION,
        applicationId: application.id,
        jobId: job.id,
        stageId: input.command.stageId,
      },
    });
  }

  await input.uow.applications.insertInterview(recorded.interview);

  const operationId = input.createId();
  const auditOccurredAt = input.now();
  const value = toInterviewRepresentation({
    interview: recorded.interview,
    application: recorded.application,
  });

  await input.uow.audit.insert({
    operationId,
    operationName: "recordInterview",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt: auditOccurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [
      { resourceType: "application", resourceId: application.id },
      { resourceType: "job", resourceId: job.id },
      { resourceType: "interview", resourceId: recorded.interview.id },
    ],
    payload: {
      schemaName: "recordInterview",
      schemaVersion: OPERATION_VERSION,
      interviewId: recorded.interview.id,
      applicationId: application.id,
      jobId: job.id,
      stageId: recorded.interview.stageId,
      participantCount: recorded.interview.participants.length,
      applicationVersion: application.version,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(auditOccurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeAddApplicationNote(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "addApplicationNote" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const peeked = await input.uow.applications.get(input.command.applicationId);
  if (peeked === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "addApplicationNote",
      code: "application_not_found",
      resources: [
        {
          resourceType: "application",
          resourceId: input.command.applicationId,
        },
      ],
      payload: {
        schemaName: "addApplicationNote",
        schemaVersion: OPERATION_VERSION,
        applicationId: input.command.applicationId,
      },
    });
  }

  const job = await input.uow.jobs.getForUpdate(peeked.jobId);
  if (job === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "addApplicationNote",
      code: "job_not_found",
      resources: [
        { resourceType: "application", resourceId: peeked.id },
        { resourceType: "job", resourceId: peeked.jobId },
      ],
      payload: {
        schemaName: "addApplicationNote",
        schemaVersion: OPERATION_VERSION,
        applicationId: peeked.id,
        jobId: peeked.jobId,
      },
    });
  }

  const application = await input.uow.applications.getForUpdate(
    input.command.applicationId,
  );
  if (application === null) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "addApplicationNote",
      code: "application_not_found",
      resources: [
        {
          resourceType: "application",
          resourceId: input.command.applicationId,
        },
        { resourceType: "job", resourceId: job.id },
      ],
      payload: {
        schemaName: "addApplicationNote",
        schemaVersion: OPERATION_VERSION,
        applicationId: input.command.applicationId,
        jobId: job.id,
      },
    });
  }

  const added = addApplicationNote({
    application,
    expectedVersion: input.command.expectedVersion,
    stages: job.stages,
    stageId: input.command.stageId ?? null,
    text: input.command.text,
    actorId: input.context.actor.id,
    createId: input.createId,
    now: input.now,
  });
  if (!added.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "addApplicationNote",
      code: added.code,
      resources: [
        { resourceType: "application", resourceId: application.id },
        { resourceType: "job", resourceId: job.id },
      ],
      payload: {
        schemaName: "addApplicationNote",
        schemaVersion: OPERATION_VERSION,
        applicationId: application.id,
        jobId: job.id,
        ...(input.command.stageId === undefined
          ? {}
          : { stageId: input.command.stageId }),
      },
    });
  }

  await input.uow.applications.insertApplicationNote(added.note);

  const operationId = input.createId();
  const auditOccurredAt = input.now();
  const value = toApplicationNoteRepresentation({
    note: added.note,
    application: added.application,
  });

  await input.uow.audit.insert({
    operationId,
    operationName: "addApplicationNote",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt: auditOccurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [
      { resourceType: "application", resourceId: application.id },
      { resourceType: "job", resourceId: job.id },
      { resourceType: "application_note", resourceId: added.note.id },
    ],
    payload: {
      schemaName: "addApplicationNote",
      schemaVersion: OPERATION_VERSION,
      noteId: added.note.id,
      applicationId: application.id,
      jobId: job.id,
      stageId: added.note.stageId,
      applicationVersion: application.version,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(auditOccurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeRequestCandidateAccess(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "requestCandidateAccess" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
  createAccessToken: () => string;
  accessChallengeDelivery: AccessChallengeDeliveryPort;
}): Promise<ExecuteResult> {
  const issued = issueAccessChallenge({
    email: input.command.email,
    createId: input.createId,
    createAccessToken: input.createAccessToken,
    hashToken,
    now: input.now,
  });
  if (!issued.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "requestCandidateAccess",
      code: issued.code,
      resources: [],
      payload: {
        schemaName: "requestCandidateAccess",
        schemaVersion: OPERATION_VERSION,
      },
    });
  }

  await input.uow.candidateAccess.saveChallenge(issued.challenge);
  await input.accessChallengeDelivery.deliver({
    email: issued.challenge.email,
    token: issued.plaintextToken,
    expiresAt: issued.challenge.expiresAt,
  });

  const operationId = input.createId();
  const occurredAt = input.now();
  const occurredAtIso = occurredAt.toISOString();
  const value = {
    id: issued.challenge.id,
    email: issued.challenge.email,
    challengeExpiresAt: issued.challenge.expiresAt.toISOString(),
    version: 1,
    createdAt: occurredAtIso,
    updatedAt: occurredAtIso,
  };

  await input.uow.audit.insert({
    operationId,
    operationName: "requestCandidateAccess",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [],
    payload: {
      schemaName: "requestCandidateAccess",
      schemaVersion: OPERATION_VERSION,
      normalizedEmail: issued.challenge.normalizedEmail,
      challengeId: issued.challenge.id,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeVerifyCandidateAccess(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "verifyCandidateAccess" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
  createAccessToken: () => string;
}): Promise<ExecuteResult> {
  const normalizedEmail = normalizeCandidateEmail(input.command.email);
  const storedChallenge =
    await input.uow.candidateAccess.findChallengeByNormalizedEmail(
      normalizedEmail,
    );
  const verified = verifyAccessChallenge({
    challenge: storedChallenge,
    token: input.command.token,
    hashToken,
    now: input.now,
  });
  if (!verified.ok) {
    if (
      verified.code === "access_challenge_expired" &&
      storedChallenge !== null
    ) {
      await input.uow.candidateAccess.deleteChallenge(storedChallenge.id);
    }
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "verifyCandidateAccess",
      code: verified.code,
      resources: [],
      payload: {
        schemaName: "verifyCandidateAccess",
        schemaVersion: OPERATION_VERSION,
        ...(storedChallenge === null
          ? {}
          : { challengeId: storedChallenge.id }),
      },
    });
  }

  const challenge = verified.challenge;
  const occurredAt = input.now();

  let candidate = await input.uow.candidates.findByNormalizedEmail(
    normalizedEmail,
  );
  if (candidate === null) {
    const name = input.command.name;
    if (name === undefined || name.trim().length === 0) {
      return persistRejection({
        uow: input.uow,
        context: input.context,
        idempotency: input.idempotency,
        createId: input.createId,
        now: input.now,
        operationName: "verifyCandidateAccess",
        code: "invalid_input",
        resources: [],
        payload: {
          schemaName: "verifyCandidateAccess",
          schemaVersion: OPERATION_VERSION,
        },
      });
    }

    const created = createCandidate({
      name,
      email: input.command.email,
      createId: input.createId,
      now: input.now,
    });
    if (!created.ok) {
      return persistRejection({
        uow: input.uow,
        context: input.context,
        idempotency: input.idempotency,
        createId: input.createId,
        now: input.now,
        operationName: "verifyCandidateAccess",
        code: created.code,
        resources: [],
        payload: {
          schemaName: "verifyCandidateAccess",
          schemaVersion: OPERATION_VERSION,
        },
      });
    }

    const write = await input.uow.candidates.insert(created.candidate);
    if (!write.ok) {
      return persistRejection({
        uow: input.uow,
        context: input.context,
        idempotency: input.idempotency,
        createId: input.createId,
        now: input.now,
        operationName: "verifyCandidateAccess",
        code: write.code,
        resources: [],
        payload: {
          schemaName: "verifyCandidateAccess",
          schemaVersion: OPERATION_VERSION,
        },
      });
    }
    candidate = created.candidate;
  }

  await input.uow.candidateAccess.deleteChallenge(challenge.id);

  const issuedSession = issueAccessSession({
    candidateId: candidate.id,
    createId: input.createId,
    createAccessToken: input.createAccessToken,
    hashToken,
    now: input.now,
  });
  await input.uow.candidateAccess.insertSession(issuedSession.session);

  const operationId = input.createId();
  const occurredAtIso = occurredAt.toISOString();
  const value = {
    id: issuedSession.session.id,
    candidateId: candidate.id,
    sessionToken: issuedSession.plaintextToken,
    expiresAt: issuedSession.session.expiresAt.toISOString(),
    version: 1,
    createdAt: occurredAtIso,
    updatedAt: occurredAtIso,
  };

  await input.uow.audit.insert({
    operationId,
    operationName: "verifyCandidateAccess",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [
      { resourceType: "candidate", resourceId: candidate.id },
      {
        resourceType: "candidate_access_session",
        resourceId: issuedSession.session.id,
      },
    ],
    payload: {
      schemaName: "verifyCandidateAccess",
      schemaVersion: OPERATION_VERSION,
      candidateId: candidate.id,
      sessionId: issuedSession.session.id,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function executeRevokeCandidateAccessSession(input: {
  uow: UnitOfWork;
  command: Extract<Command, { type: "revokeCandidateAccessSession" }>;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
}): Promise<ExecuteResult> {
  const storedSession = await input.uow.candidateAccess.findSessionByTokenHash(
    hashToken(input.command.sessionToken),
  );
  const resolved = resolveAccessSession({
    session: storedSession,
    now: input.now,
  });
  if (!resolved.ok) {
    return persistRejection({
      uow: input.uow,
      context: input.context,
      idempotency: input.idempotency,
      createId: input.createId,
      now: input.now,
      operationName: "revokeCandidateAccessSession",
      code: resolved.code,
      resources:
        resolved.session === null
          ? []
          : [
              {
                resourceType: "candidate_access_session",
                resourceId: resolved.session.id,
              },
            ],
      payload: {
        schemaName: "revokeCandidateAccessSession",
        schemaVersion: OPERATION_VERSION,
      },
    });
  }

  const occurredAt = input.now();
  const revoked = revokeAccessSession({
    session: resolved.session,
    now: input.now,
  });
  await input.uow.candidateAccess.saveSession(revoked);

  const operationId = input.createId();
  const occurredAtIso = occurredAt.toISOString();
  const value = {
    id: resolved.session.id,
    candidateId: resolved.session.candidateId,
    revoked: true as const,
    version: 1,
    createdAt: resolved.session.createdAt.toISOString(),
    updatedAt: occurredAtIso,
  };

  await input.uow.audit.insert({
    operationId,
    operationName: "revokeCandidateAccessSession",
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "succeeded",
    rejectionCode: null,
    resources: [
      {
        resourceType: "candidate_access_session",
        resourceId: resolved.session.id,
      },
    ],
    payload: {
      schemaName: "revokeCandidateAccessSession",
      schemaVersion: OPERATION_VERSION,
      sessionId: resolved.session.id,
      candidateId: resolved.session.candidateId,
    },
  });

  const successResult: ExecuteResult = {
    outcome: "succeeded",
    operationId,
    value,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: successResult,
  });

  return successResult;
}

async function persistRejection(input: {
  uow: UnitOfWork;
  context: ExecuteContext;
  idempotency: NonNullable<ExecuteContext["idempotency"]>;
  createId: () => string;
  now: () => Date;
  operationName: string;
  code: string;
  resources: AuditEntry["resources"];
  payload: unknown;
}): Promise<ExecuteResult> {
  const operationId = input.createId();
  const occurredAt = input.now();

  await input.uow.audit.insert({
    operationId,
    operationName: input.operationName,
    operationVersion: OPERATION_VERSION,
    actorId: input.context.actor.id,
    delegatedRecruiterId: input.context.delegatedRecruiterId ?? null,
    correlationId: input.context.correlationId,
    causationId: input.context.causationId ?? null,
    occurredAt,
    result: "rejected",
    rejectionCode: input.code,
    resources: input.resources,
    payload: input.payload,
  });

  const rejection: ExecuteResult = {
    outcome: "rejected",
    operationId,
    code: input.code,
  };

  await input.uow.idempotency.complete({
    actorId: input.context.actor.id,
    key: input.idempotency.key,
    fingerprint: input.idempotency.fingerprint,
    expiresAt: new Date(occurredAt.getTime() + IDEMPOTENCY_TTL_MS),
    resultEnvelope: rejection,
  });

  return rejection;
}
