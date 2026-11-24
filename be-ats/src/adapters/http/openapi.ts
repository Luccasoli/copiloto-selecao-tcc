import { createHash } from "node:crypto";

import { Type } from "@sinclair/typebox";

import {
  ApplicationDetailRepresentationSchema,
  ApplicationRepresentationSchema,
  ApplicationStatusChangeRepresentationSchema,
  CandidateAccessChallengeRepresentationSchema,
  CandidateAccessSessionRepresentationSchema,
  CandidateAccessSessionRevocationRepresentationSchema,
  CandidateApplicationRepresentationSchema,
  CandidateRepresentationSchema,
  CreateApplicationCommandSchema,
  CreateCandidateApplicationCommandSchema,
  CreateCandidateCommandSchema,
  CreateJobCommandSchema,
  CreateJobFromTemplateCommandSchema,
  CreateJobTemplateCommandSchema,
  CreateJobTemplateFromJobCommandSchema,
  DuplicateJobCommandSchema,
  EvaluationRepresentationSchema,
  InterviewRepresentationSchema,
  ApplicationNoteRepresentationSchema,
  HireApplicationCommandSchema,
  JobRepresentationSchema,
  JobTemplateRepresentationSchema,
  MoveApplicationCommandSchema,
  MoveApplicationRepresentationSchema,
  ReconfigureEvaluationRubricCommandSchema,
  ReconfigureHiringProcessCommandSchema,
  RejectApplicationCommandSchema,
  ReopenApplicationCommandSchema,
  RequestCandidateAccessCommandSchema,
  SubmitEvaluationCommandSchema,
  RecordInterviewCommandSchema,
  AddApplicationNoteCommandSchema,
  UpdateJobBasicsCommandSchema,
  UpdateJobCandidateFormCommandSchema,
  UpdateJobCompensationCommandSchema,
  UpdateJobHiringTeamCommandSchema,
  UpdateJobLocationWorkModeCommandSchema,
  UpdateJobRequisitionCommandSchema,
  UpdateJobRoleDetailsCommandSchema,
  VerifyCandidateAccessCommandSchema,
  WithdrawApplicationCommandSchema,
} from "../../application/contracts/commands.js";
import {
  ApplicationListPageSchema,
  AuditListPageSchema,
  CandidateApplicationListPageSchema,
  CandidateListPageSchema,
  JobApplyProjectionSchema,
  JobListPageSchema,
  JobTemplateListPageSchema,
} from "../../application/contracts/queries.js";
import { ProblemDetailsSchema } from "./problem-details.js";
import { OPENAPI_EXAMPLES } from "./openapi-examples.js";

export const ListJobsQuerystringSchema = Type.Object(
  {
    status: Type.Optional(
      Type.Union([
        Type.Literal("draft"),
        Type.Literal("open"),
        Type.Literal("closed"),
      ]),
    ),
    limit: Type.Optional(
      Type.String({ pattern: "^(?:[1-9]|[1-9][0-9]|100)$" }),
    ),
    cursor: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

export const ListJobTemplatesQuerystringSchema = Type.Object(
  {
    limit: Type.Optional(
      Type.String({ pattern: "^(?:[1-9]|[1-9][0-9]|100)$" }),
    ),
    cursor: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

export const ListCandidatesQuerystringSchema = Type.Object(
  {
    q: Type.Optional(Type.String({ minLength: 1 })),
    limit: Type.Optional(
      Type.String({ pattern: "^(?:[1-9]|[1-9][0-9]|100)$" }),
    ),
    cursor: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

export const ListApplicationsQuerystringSchema = Type.Object(
  {
    jobId: Type.Optional(Type.String({ format: "uuid" })),
    candidateId: Type.Optional(Type.String({ format: "uuid" })),
    status: Type.Optional(
      Type.Union([
        Type.Literal("active"),
        Type.Literal("hired"),
        Type.Literal("rejected"),
        Type.Literal("withdrawn"),
      ]),
    ),
    currentStageId: Type.Optional(Type.String({ format: "uuid" })),
    limit: Type.Optional(
      Type.String({ pattern: "^(?:[1-9]|[1-9][0-9]|100)$" }),
    ),
    cursor: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

export const ListAuditEntriesQuerystringSchema = Type.Object(
  {
    occurredFrom: Type.Optional(Type.String({ format: "date-time" })),
    occurredTo: Type.Optional(Type.String({ format: "date-time" })),
    actorId: Type.Optional(Type.String({ format: "uuid" })),
    actorType: Type.Optional(
      Type.Union([Type.Literal("recruiter"), Type.Literal("automation")]),
    ),
    operationName: Type.Optional(Type.String({ minLength: 1 })),
    resourceType: Type.Optional(Type.String({ minLength: 1 })),
    resourceId: Type.Optional(Type.String({ format: "uuid" })),
    result: Type.Optional(
      Type.Union([Type.Literal("succeeded"), Type.Literal("rejected")]),
    ),
    correlationId: Type.Optional(Type.String({ format: "uuid" })),
    limit: Type.Optional(
      Type.String({ pattern: "^(?:[1-9]|[1-9][0-9]|100)$" }),
    ),
    cursor: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

export const CreateJobBodySchema = Type.Omit(CreateJobCommandSchema, ["type"]);

export const CreateJobTemplateBodySchema = Type.Omit(
  CreateJobTemplateCommandSchema,
  ["type"],
);

export const CreateJobTemplateFromJobBodySchema = Type.Omit(
  CreateJobTemplateFromJobCommandSchema,
  ["type"],
);

export const CreateJobFromTemplateBodySchema = Type.Omit(
  CreateJobFromTemplateCommandSchema,
  ["type"],
);

export const DuplicateJobBodySchema = Type.Omit(DuplicateJobCommandSchema, [
  "type",
  "jobId",
]);

export const CreateCandidateBodySchema = Type.Omit(
  CreateCandidateCommandSchema,
  ["type"],
);

export const CreateApplicationBodySchema = Type.Omit(
  CreateApplicationCommandSchema,
  ["type"],
);

export const RequestCandidateAccessBodySchema = Type.Omit(
  RequestCandidateAccessCommandSchema,
  ["type"],
);

export const VerifyCandidateAccessBodySchema = Type.Omit(
  VerifyCandidateAccessCommandSchema,
  ["type"],
);

export const CreateCandidateApplicationBodySchema = Type.Omit(
  CreateCandidateApplicationCommandSchema,
  ["type", "sessionToken"],
);

export const LastAccessChallengeRepresentationSchema = Type.Object(
  {
    email: Type.String(),
    token: Type.String({ minLength: 1 }),
    expiresAt: Type.String({ format: "date-time" }),
  },
  { additionalProperties: false },
);

export const ListMyApplicationsQuerystringSchema = Type.Object(
  {
    limit: Type.Optional(
      Type.String({ pattern: "^(?:[1-9]|[1-9][0-9]|100)$" }),
    ),
    cursor: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

export const MoveApplicationBodySchema = Type.Omit(
  MoveApplicationCommandSchema,
  ["type", "applicationId", "expectedVersion"],
);

export const HireApplicationBodySchema = Type.Omit(
  HireApplicationCommandSchema,
  ["type", "applicationId", "expectedVersion"],
);

export const RejectApplicationBodySchema = Type.Omit(
  RejectApplicationCommandSchema,
  ["type", "applicationId", "expectedVersion"],
);

export const WithdrawApplicationBodySchema = Type.Omit(
  WithdrawApplicationCommandSchema,
  ["type", "applicationId", "expectedVersion"],
);

export const ReopenApplicationBodySchema = Type.Omit(
  ReopenApplicationCommandSchema,
  ["type", "applicationId", "expectedVersion"],
);

export const SubmitEvaluationBodySchema = Type.Omit(
  SubmitEvaluationCommandSchema,
  ["type", "applicationId", "expectedVersion"],
);

export const RecordInterviewBodySchema = Type.Omit(
  RecordInterviewCommandSchema,
  ["type", "applicationId", "expectedVersion"],
);

export const AddApplicationNoteBodySchema = Type.Omit(
  AddApplicationNoteCommandSchema,
  ["type", "applicationId", "expectedVersion"],
);

export const UpdateJobDetailsBodySchema = Type.Object(
  {
    title: Type.Optional(Type.String({ minLength: 1 })),
    description: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false, minProperties: 1 },
);

export const UpdateCandidateBodySchema = Type.Object(
  {
    name: Type.Optional(Type.String({ minLength: 1 })),
    email: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false, minProperties: 1 },
);

export const EmptyBodySchema = Type.Object({}, { additionalProperties: false });

export const ReconfigureHiringProcessBodySchema = Type.Omit(
  ReconfigureHiringProcessCommandSchema,
  ["type", "jobId", "expectedVersion"],
);

export const ReconfigureEvaluationRubricBodySchema = Type.Omit(
  ReconfigureEvaluationRubricCommandSchema,
  ["type", "jobId", "expectedVersion"],
);

export const UpdateJobBasicsBodySchema = Type.Omit(
  UpdateJobBasicsCommandSchema,
  ["type", "jobId", "expectedVersion"],
);

export const UpdateJobRoleDetailsBodySchema = Type.Omit(
  UpdateJobRoleDetailsCommandSchema,
  ["type", "jobId", "expectedVersion"],
);

export const UpdateJobLocationWorkModeBodySchema = Type.Omit(
  UpdateJobLocationWorkModeCommandSchema,
  ["type", "jobId", "expectedVersion"],
);

export const UpdateJobCompensationBodySchema = Type.Omit(
  UpdateJobCompensationCommandSchema,
  ["type", "jobId", "expectedVersion"],
);

export const UpdateJobRequisitionBodySchema = Type.Omit(
  UpdateJobRequisitionCommandSchema,
  ["type", "jobId", "expectedVersion"],
);

export const UpdateJobHiringTeamBodySchema = Type.Omit(
  UpdateJobHiringTeamCommandSchema,
  ["type", "jobId", "expectedVersion"],
);

export const UpdateJobCandidateFormBodySchema = Type.Omit(
  UpdateJobCandidateFormCommandSchema,
  ["type", "jobId", "expectedVersion"],
);

export const JobIdParamsSchema = Type.Object(
  {
    jobId: Type.String({ format: "uuid" }),
  },
  { additionalProperties: false },
);

export const listJobsRouteContract = {
  querystring: ListJobsQuerystringSchema,
  response: {
    200: JobListPageSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
  },
} as const;

export const createJobRouteContract = {
  body: CreateJobBodySchema,
  response: {
    201: JobRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
  },
} as const;

export const getJobRouteContract = {
  params: JobIdParamsSchema,
  response: {
    200: JobRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
  },
} as const;

export const listJobTemplatesRouteContract = {
  querystring: ListJobTemplatesQuerystringSchema,
  response: {
    200: JobTemplateListPageSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
  },
} as const;

export const createJobTemplateRouteContract = {
  body: CreateJobTemplateBodySchema,
  response: {
    201: JobTemplateRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
  },
} as const;

export const createJobTemplateFromJobRouteContract = {
  body: CreateJobTemplateFromJobBodySchema,
  response: {
    201: JobTemplateRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
  },
} as const;

export const createJobFromTemplateRouteContract = {
  body: CreateJobFromTemplateBodySchema,
  response: {
    201: JobRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
  },
} as const;

export const duplicateJobRouteContract = {
  params: JobIdParamsSchema,
  body: DuplicateJobBodySchema,
  response: {
    201: JobRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
  },
} as const;

export const updateJobDetailsRouteContract = {
  params: JobIdParamsSchema,
  body: UpdateJobDetailsBodySchema,
  response: {
    200: JobRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    412: ProblemDetailsSchema,
    428: ProblemDetailsSchema,
  },
} as const;

export const jobStatusTransitionRouteContract = {
  params: JobIdParamsSchema,
  body: EmptyBodySchema,
  response: {
    200: JobRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    412: ProblemDetailsSchema,
    428: ProblemDetailsSchema,
  },
} as const;

export const reconfigureHiringProcessRouteContract = {
  params: JobIdParamsSchema,
  body: ReconfigureHiringProcessBodySchema,
  response: {
    200: JobRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    412: ProblemDetailsSchema,
    428: ProblemDetailsSchema,
  },
} as const;

export const reconfigureEvaluationRubricRouteContract = {
  params: JobIdParamsSchema,
  body: ReconfigureEvaluationRubricBodySchema,
  response: {
    200: JobRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    412: ProblemDetailsSchema,
    428: ProblemDetailsSchema,
  },
} as const;

export const updateJobBasicsRouteContract = {
  params: JobIdParamsSchema,
  body: UpdateJobBasicsBodySchema,
  response: {
    200: JobRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    412: ProblemDetailsSchema,
    428: ProblemDetailsSchema,
  },
} as const;

export const updateJobRoleDetailsRouteContract = {
  params: JobIdParamsSchema,
  body: UpdateJobRoleDetailsBodySchema,
  response: {
    200: JobRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    412: ProblemDetailsSchema,
    428: ProblemDetailsSchema,
  },
} as const;

export const updateJobLocationWorkModeRouteContract = {
  params: JobIdParamsSchema,
  body: UpdateJobLocationWorkModeBodySchema,
  response: {
    200: JobRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    412: ProblemDetailsSchema,
    428: ProblemDetailsSchema,
  },
} as const;

export const updateJobCompensationRouteContract = {
  params: JobIdParamsSchema,
  body: UpdateJobCompensationBodySchema,
  response: {
    200: JobRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    412: ProblemDetailsSchema,
    428: ProblemDetailsSchema,
  },
} as const;

export const updateJobRequisitionRouteContract = {
  params: JobIdParamsSchema,
  body: UpdateJobRequisitionBodySchema,
  response: {
    200: JobRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    412: ProblemDetailsSchema,
    428: ProblemDetailsSchema,
  },
} as const;

export const updateJobHiringTeamRouteContract = {
  params: JobIdParamsSchema,
  body: UpdateJobHiringTeamBodySchema,
  response: {
    200: JobRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    412: ProblemDetailsSchema,
    428: ProblemDetailsSchema,
  },
} as const;

export const updateJobCandidateFormRouteContract = {
  params: JobIdParamsSchema,
  body: UpdateJobCandidateFormBodySchema,
  response: {
    200: JobRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    412: ProblemDetailsSchema,
    428: ProblemDetailsSchema,
  },
} as const;

export const JobTemplateIdParamsSchema = Type.Object(
  {
    templateId: Type.String({ format: "uuid" }),
  },
  { additionalProperties: false },
);

export const getJobTemplateRouteContract = {
  params: JobTemplateIdParamsSchema,
  response: {
    200: JobTemplateRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
  },
} as const;

const jobTemplateSectionMutationResponse = {
  200: JobTemplateRepresentationSchema,
  400: ProblemDetailsSchema,
  401: ProblemDetailsSchema,
  403: ProblemDetailsSchema,
  404: ProblemDetailsSchema,
  409: ProblemDetailsSchema,
  412: ProblemDetailsSchema,
  428: ProblemDetailsSchema,
} as const;

export const updateJobTemplateBasicsRouteContract = {
  params: JobTemplateIdParamsSchema,
  body: UpdateJobBasicsBodySchema,
  response: jobTemplateSectionMutationResponse,
} as const;

export const updateJobTemplateRoleDetailsRouteContract = {
  params: JobTemplateIdParamsSchema,
  body: UpdateJobRoleDetailsBodySchema,
  response: jobTemplateSectionMutationResponse,
} as const;

export const updateJobTemplateLocationWorkModeRouteContract = {
  params: JobTemplateIdParamsSchema,
  body: UpdateJobLocationWorkModeBodySchema,
  response: jobTemplateSectionMutationResponse,
} as const;

export const updateJobTemplateCompensationRouteContract = {
  params: JobTemplateIdParamsSchema,
  body: UpdateJobCompensationBodySchema,
  response: jobTemplateSectionMutationResponse,
} as const;

export const updateJobTemplateRequisitionRouteContract = {
  params: JobTemplateIdParamsSchema,
  body: UpdateJobRequisitionBodySchema,
  response: jobTemplateSectionMutationResponse,
} as const;

export const updateJobTemplateHiringTeamRouteContract = {
  params: JobTemplateIdParamsSchema,
  body: UpdateJobHiringTeamBodySchema,
  response: jobTemplateSectionMutationResponse,
} as const;

export const updateJobTemplateCandidateFormRouteContract = {
  params: JobTemplateIdParamsSchema,
  body: UpdateJobCandidateFormBodySchema,
  response: jobTemplateSectionMutationResponse,
} as const;

export const reconfigureJobTemplateHiringProcessRouteContract = {
  params: JobTemplateIdParamsSchema,
  body: ReconfigureHiringProcessBodySchema,
  response: jobTemplateSectionMutationResponse,
} as const;

export const reconfigureJobTemplateEvaluationRubricRouteContract = {
  params: JobTemplateIdParamsSchema,
  body: ReconfigureEvaluationRubricBodySchema,
  response: jobTemplateSectionMutationResponse,
} as const;

export const CandidateIdParamsSchema = Type.Object(
  {
    candidateId: Type.String({ format: "uuid" }),
  },
  { additionalProperties: false },
);

export const ApplicationIdParamsSchema = Type.Object(
  {
    applicationId: Type.String({ format: "uuid" }),
  },
  { additionalProperties: false },
);

export const listCandidatesRouteContract = {
  querystring: ListCandidatesQuerystringSchema,
  response: {
    200: CandidateListPageSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
  },
} as const;

export const createCandidateRouteContract = {
  body: CreateCandidateBodySchema,
  response: {
    201: CandidateRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
  },
} as const;

export const createApplicationRouteContract = {
  body: CreateApplicationBodySchema,
  response: {
    201: ApplicationRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
  },
} as const;

export const listApplicationsRouteContract = {
  querystring: ListApplicationsQuerystringSchema,
  response: {
    200: ApplicationListPageSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
  },
} as const;

export const listAuditEntriesRouteContract = {
  querystring: ListAuditEntriesQuerystringSchema,
  response: {
    200: AuditListPageSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
  },
} as const;

export const getApplicationRouteContract = {
  params: ApplicationIdParamsSchema,
  response: {
    200: ApplicationDetailRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
  },
} as const;

export const moveApplicationRouteContract = {
  params: ApplicationIdParamsSchema,
  body: MoveApplicationBodySchema,
  response: {
    200: MoveApplicationRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    412: ProblemDetailsSchema,
    428: ProblemDetailsSchema,
  },
} as const;

const applicationStatusChangeResponse = {
  200: ApplicationStatusChangeRepresentationSchema,
  400: ProblemDetailsSchema,
  401: ProblemDetailsSchema,
  403: ProblemDetailsSchema,
  404: ProblemDetailsSchema,
  409: ProblemDetailsSchema,
  412: ProblemDetailsSchema,
  428: ProblemDetailsSchema,
} as const;

export const hireApplicationRouteContract = {
  params: ApplicationIdParamsSchema,
  body: HireApplicationBodySchema,
  response: applicationStatusChangeResponse,
} as const;

export const rejectApplicationRouteContract = {
  params: ApplicationIdParamsSchema,
  body: RejectApplicationBodySchema,
  response: applicationStatusChangeResponse,
} as const;

export const withdrawApplicationRouteContract = {
  params: ApplicationIdParamsSchema,
  body: WithdrawApplicationBodySchema,
  response: applicationStatusChangeResponse,
} as const;

export const reopenApplicationRouteContract = {
  params: ApplicationIdParamsSchema,
  body: ReopenApplicationBodySchema,
  response: applicationStatusChangeResponse,
} as const;

export const submitEvaluationRouteContract = {
  params: ApplicationIdParamsSchema,
  body: SubmitEvaluationBodySchema,
  response: {
    201: EvaluationRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    412: ProblemDetailsSchema,
    428: ProblemDetailsSchema,
  },
} as const;

export const recordInterviewRouteContract = {
  params: ApplicationIdParamsSchema,
  body: RecordInterviewBodySchema,
  response: {
    201: InterviewRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    412: ProblemDetailsSchema,
    428: ProblemDetailsSchema,
  },
} as const;

export const addApplicationNoteRouteContract = {
  params: ApplicationIdParamsSchema,
  body: AddApplicationNoteBodySchema,
  response: {
    201: ApplicationNoteRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    412: ProblemDetailsSchema,
    428: ProblemDetailsSchema,
  },
} as const;

export const getCandidateRouteContract = {
  params: CandidateIdParamsSchema,
  response: {
    200: CandidateRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
  },
} as const;

export const updateCandidateRouteContract = {
  params: CandidateIdParamsSchema,
  body: UpdateCandidateBodySchema,
  response: {
    200: CandidateRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    403: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    412: ProblemDetailsSchema,
    428: ProblemDetailsSchema,
  },
} as const;

export const requestCandidateAccessRouteContract = {
  body: RequestCandidateAccessBodySchema,
  response: {
    201: CandidateAccessChallengeRepresentationSchema,
    400: ProblemDetailsSchema,
    503: ProblemDetailsSchema,
  },
} as const;

export const verifyCandidateAccessRouteContract = {
  body: VerifyCandidateAccessBodySchema,
  response: {
    201: CandidateAccessSessionRepresentationSchema,
    400: ProblemDetailsSchema,
    503: ProblemDetailsSchema,
  },
} as const;

export const revokeCandidateAccessSessionRouteContract = {
  body: EmptyBodySchema,
  response: {
    200: CandidateAccessSessionRevocationRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    503: ProblemDetailsSchema,
  },
} as const;

export const lastAccessChallengeRouteContract = {
  response: {
    200: LastAccessChallengeRepresentationSchema,
    404: ProblemDetailsSchema,
  },
} as const;

export const getJobApplyProjectionRouteContract = {
  params: JobIdParamsSchema,
  response: {
    200: JobApplyProjectionSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    503: ProblemDetailsSchema,
  },
} as const;

export const createCandidateApplicationRouteContract = {
  body: CreateCandidateApplicationBodySchema,
  response: {
    201: CandidateApplicationRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    409: ProblemDetailsSchema,
    503: ProblemDetailsSchema,
  },
} as const;

export const listMyApplicationsRouteContract = {
  querystring: ListMyApplicationsQuerystringSchema,
  response: {
    200: CandidateApplicationListPageSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    503: ProblemDetailsSchema,
  },
} as const;

export const getMyApplicationRouteContract = {
  params: ApplicationIdParamsSchema,
  response: {
    200: CandidateApplicationRepresentationSchema,
    400: ProblemDetailsSchema,
    401: ProblemDetailsSchema,
    404: ProblemDetailsSchema,
    503: ProblemDetailsSchema,
  },
} as const;

const uuidHeader = {
  schema: Type.String({ format: "uuid" }),
};

const stringHeader = {
  schema: Type.String({ minLength: 1 }),
};

function buildJobStatusTransitionOpenApi(
  operationId: "openJob" | "closeJob" | "reopenJob",
) {
  return {
    operationId,
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: "jobId",
        in: "path",
        required: true,
        schema: Type.String({ format: "uuid" }),
      },
      {
        name: "If-Match",
        in: "header",
        required: true,
        ...stringHeader,
      },
      {
        name: "Idempotency-Key",
        in: "header",
        required: true,
        ...stringHeader,
      },
      {
        name: "Correlation-Id",
        in: "header",
        required: false,
        ...uuidHeader,
      },
      {
        name: "Causation-Id",
        in: "header",
        required: false,
        ...uuidHeader,
      },
      {
        name: "Delegated-Recruiter-Id",
        in: "header",
        required: false,
        ...uuidHeader,
      },
    ],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: jobStatusTransitionRouteContract.body,
        },
      },
    },
    responses: {
      "200": {
        description: "Updated Job Status",
        headers: {
          "Correlation-Id": uuidHeader,
          "Operation-Id": uuidHeader,
          ETag: stringHeader,
        },
        content: {
          "application/json": {
            schema: jobStatusTransitionRouteContract.response[200],
          },
        },
      },
      "400": {
        description: "Invalid input",
        content: {
          "application/problem+json": {
            schema: jobStatusTransitionRouteContract.response[400],
          },
        },
      },
      "401": {
        description: "Unauthenticated",
        content: {
          "application/problem+json": {
            schema: jobStatusTransitionRouteContract.response[401],
          },
        },
      },
      "403": {
        description: "Forbidden",
        content: {
          "application/problem+json": {
            schema: jobStatusTransitionRouteContract.response[403],
          },
        },
      },
      "404": {
        description: "Not found",
        content: {
          "application/problem+json": {
            schema: jobStatusTransitionRouteContract.response[404],
          },
        },
      },
      "409": {
        description: "Conflict",
        content: {
          "application/problem+json": {
            schema: jobStatusTransitionRouteContract.response[409],
          },
        },
      },
      "412": {
        description: "Precondition Failed",
        content: {
          "application/problem+json": {
            schema: jobStatusTransitionRouteContract.response[412],
          },
        },
      },
      "428": {
        description: "Precondition Required",
        content: {
          "application/problem+json": {
            schema: jobStatusTransitionRouteContract.response[428],
          },
        },
      },
    },
  };
}

function buildJobSectionMutationOpenApi(input: {
  operationId:
    | "updateJobBasics"
    | "updateJobRoleDetails"
    | "updateJobLocationWorkMode"
    | "updateJobCompensation"
    | "updateJobRequisition"
    | "updateJobHiringTeam"
    | "updateJobCandidateForm";
  description: string;
  body:
    | typeof UpdateJobBasicsBodySchema
    | typeof UpdateJobRoleDetailsBodySchema
    | typeof UpdateJobLocationWorkModeBodySchema
    | typeof UpdateJobCompensationBodySchema
    | typeof UpdateJobRequisitionBodySchema
    | typeof UpdateJobHiringTeamBodySchema
    | typeof UpdateJobCandidateFormBodySchema;
  example:
    | typeof OPENAPI_EXAMPLES.updateJobBasicsRequest
    | typeof OPENAPI_EXAMPLES.updateJobRoleDetailsRequest
    | typeof OPENAPI_EXAMPLES.updateJobLocationWorkModeRequest
    | typeof OPENAPI_EXAMPLES.updateJobCompensationRequest
    | typeof OPENAPI_EXAMPLES.updateJobRequisitionRequest
    | typeof OPENAPI_EXAMPLES.updateJobHiringTeamRequest
    | typeof OPENAPI_EXAMPLES.updateJobCandidateFormRequest;
  responseExample: typeof OPENAPI_EXAMPLES.updateJobBasicsResponse;
  responses:
    | typeof updateJobBasicsRouteContract.response
    | typeof updateJobRoleDetailsRouteContract.response
    | typeof updateJobLocationWorkModeRouteContract.response
    | typeof updateJobCompensationRouteContract.response
    | typeof updateJobRequisitionRouteContract.response
    | typeof updateJobHiringTeamRouteContract.response
    | typeof updateJobCandidateFormRouteContract.response;
}) {
  return {
    operationId: input.operationId,
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: "jobId",
        in: "path",
        required: true,
        schema: Type.String({ format: "uuid" }),
      },
      {
        name: "If-Match",
        in: "header",
        required: true,
        ...stringHeader,
      },
      {
        name: "Idempotency-Key",
        in: "header",
        required: true,
        ...stringHeader,
      },
      {
        name: "Correlation-Id",
        in: "header",
        required: false,
        ...uuidHeader,
      },
      {
        name: "Causation-Id",
        in: "header",
        required: false,
        ...uuidHeader,
      },
      {
        name: "Delegated-Recruiter-Id",
        in: "header",
        required: false,
        ...uuidHeader,
      },
    ],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: input.body,
          example: input.example,
        },
      },
    },
    responses: {
      "200": {
        description: input.description,
        headers: {
          "Correlation-Id": uuidHeader,
          "Operation-Id": uuidHeader,
          ETag: stringHeader,
        },
        content: {
          "application/json": {
            schema: input.responses[200],
            example: input.responseExample,
          },
        },
      },
      "400": {
        description: "Invalid input",
        content: {
          "application/problem+json": {
            schema: input.responses[400],
          },
        },
      },
      "401": {
        description: "Unauthenticated",
        content: {
          "application/problem+json": {
            schema: input.responses[401],
          },
        },
      },
      "403": {
        description: "Forbidden",
        content: {
          "application/problem+json": {
            schema: input.responses[403],
          },
        },
      },
      "404": {
        description: "Not found",
        content: {
          "application/problem+json": {
            schema: input.responses[404],
          },
        },
      },
      "409": {
        description: "Conflict",
        content: {
          "application/problem+json": {
            schema: input.responses[409],
          },
        },
      },
      "412": {
        description: "Precondition failed",
        content: {
          "application/problem+json": {
            schema: input.responses[412],
          },
        },
      },
      "428": {
        description: "Precondition required",
        content: {
          "application/problem+json": {
            schema: input.responses[428],
          },
        },
      },
    },
  };
}

function buildJobTemplateSectionMutationOpenApi(input: {
  operationId:
    | "updateJobTemplateBasics"
    | "updateJobTemplateRoleDetails"
    | "updateJobTemplateLocationWorkMode"
    | "updateJobTemplateCompensation"
    | "updateJobTemplateRequisition"
    | "updateJobTemplateHiringTeam"
    | "updateJobTemplateCandidateForm";
  description: string;
  body:
    | typeof UpdateJobBasicsBodySchema
    | typeof UpdateJobRoleDetailsBodySchema
    | typeof UpdateJobLocationWorkModeBodySchema
    | typeof UpdateJobCompensationBodySchema
    | typeof UpdateJobRequisitionBodySchema
    | typeof UpdateJobHiringTeamBodySchema
    | typeof UpdateJobCandidateFormBodySchema;
  example: unknown;
  responseExample: unknown;
  responses: typeof updateJobTemplateBasicsRouteContract.response;
}) {
  return {
    operationId: input.operationId,
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: "templateId",
        in: "path",
        required: true,
        schema: Type.String({ format: "uuid" }),
      },
      {
        name: "If-Match",
        in: "header",
        required: true,
        ...stringHeader,
      },
      {
        name: "Idempotency-Key",
        in: "header",
        required: true,
        ...stringHeader,
      },
      {
        name: "Correlation-Id",
        in: "header",
        required: false,
        ...uuidHeader,
      },
      {
        name: "Causation-Id",
        in: "header",
        required: false,
        ...uuidHeader,
      },
      {
        name: "Delegated-Recruiter-Id",
        in: "header",
        required: false,
        ...uuidHeader,
      },
    ],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: input.body,
          example: input.example,
        },
      },
    },
    responses: {
      "200": {
        description: input.description,
        headers: {
          "Correlation-Id": uuidHeader,
          "Operation-Id": uuidHeader,
          ETag: stringHeader,
        },
        content: {
          "application/json": {
            schema: input.responses[200],
            example: input.responseExample,
          },
        },
      },
      "400": {
        description: "Invalid input",
        content: {
          "application/problem+json": {
            schema: input.responses[400],
          },
        },
      },
      "401": {
        description: "Unauthenticated",
        content: {
          "application/problem+json": {
            schema: input.responses[401],
          },
        },
      },
      "403": {
        description: "Forbidden",
        content: {
          "application/problem+json": {
            schema: input.responses[403],
          },
        },
      },
      "404": {
        description: "Not found",
        content: {
          "application/problem+json": {
            schema: input.responses[404],
          },
        },
      },
      "409": {
        description: "Conflict",
        content: {
          "application/problem+json": {
            schema: input.responses[409],
          },
        },
      },
      "412": {
        description: "Precondition failed",
        content: {
          "application/problem+json": {
            schema: input.responses[412],
          },
        },
      },
      "428": {
        description: "Precondition required",
        content: {
          "application/problem+json": {
            schema: input.responses[428],
          },
        },
      },
    },
  };
}

export function buildIdempotencyFingerprint(input: {
  method: string;
  path: string;
  body: unknown;
}): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        method: input.method,
        path: input.path,
        body: input.body,
      }),
    )
    .digest("hex");
}

function buildApplicationStatusChangeOpenApi(input: {
  operationId:
    | "hireApplication"
    | "rejectApplication"
    | "withdrawApplication"
    | "reopenApplication";
  body:
    | typeof HireApplicationBodySchema
    | typeof RejectApplicationBodySchema
    | typeof WithdrawApplicationBodySchema
    | typeof ReopenApplicationBodySchema;
  description: string;
}) {
  return {
    operationId: input.operationId,
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: "applicationId",
        in: "path",
        required: true,
        schema: Type.String({ format: "uuid" }),
      },
      {
        name: "Idempotency-Key",
        in: "header",
        required: true,
        ...stringHeader,
      },
      {
        name: "If-Match",
        in: "header",
        required: true,
        ...stringHeader,
      },
      {
        name: "Correlation-Id",
        in: "header",
        required: false,
        ...uuidHeader,
      },
      {
        name: "Causation-Id",
        in: "header",
        required: false,
        ...uuidHeader,
      },
      {
        name: "Delegated-Recruiter-Id",
        in: "header",
        required: false,
        ...uuidHeader,
      },
    ],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: input.body,
        },
      },
    },
    responses: {
      "200": {
        description: input.description,
        headers: {
          "Correlation-Id": uuidHeader,
          "Operation-Id": uuidHeader,
          ETag: stringHeader,
        },
        content: {
          "application/json": {
            schema: ApplicationStatusChangeRepresentationSchema,
          },
        },
      },
      "400": {
        description: "Invalid input",
        content: {
          "application/problem+json": {
            schema: ProblemDetailsSchema,
          },
        },
      },
      "401": {
        description: "Unauthenticated",
        content: {
          "application/problem+json": {
            schema: ProblemDetailsSchema,
          },
        },
      },
      "403": {
        description: "Forbidden",
        content: {
          "application/problem+json": {
            schema: ProblemDetailsSchema,
          },
        },
      },
      "404": {
        description: "Not found",
        content: {
          "application/problem+json": {
            schema: ProblemDetailsSchema,
          },
        },
      },
      "409": {
        description: "Conflict",
        content: {
          "application/problem+json": {
            schema: ProblemDetailsSchema,
          },
        },
      },
      "412": {
        description: "Precondition Failed",
        content: {
          "application/problem+json": {
            schema: ProblemDetailsSchema,
          },
        },
      },
      "428": {
        description: "Precondition Required",
        content: {
          "application/problem+json": {
            schema: ProblemDetailsSchema,
          },
        },
      },
    },
  };
}

const OPERATION_DOCS: Record<string, { tags: string[]; description: string }> =
  {
    listAuditEntries: {
      tags: ["Audit"],
      description: "List audit entries with optional filters.",
    },
    listApplications: {
      tags: ["Applications"],
      description: "List applications with optional filters.",
    },
    createApplication: {
      tags: ["Applications"],
      description:
        "Create an Application for a Candidate on a Job. Requires one screening answer per Screening Question on the Job. Well-formed eliminatory failure persists the Application as rejected with an Application Decision of kind screening_knockout.",
    },
    getApplication: {
      tags: ["Applications"],
      description: "Get application detail including history.",
    },
    moveApplication: {
      tags: ["Applications"],
      description: "Move an application to another hiring-process stage.",
    },
    hireApplication: {
      tags: ["Applications"],
      description: "Mark an application as hired.",
    },
    rejectApplication: {
      tags: ["Applications"],
      description: "Reject an application.",
    },
    withdrawApplication: {
      tags: ["Applications"],
      description: "Withdraw an application.",
    },
    reopenApplication: {
      tags: ["Applications"],
      description: "Reopen a terminal application.",
    },
    submitEvaluation: {
      tags: ["Applications"],
      description: "Submit an evaluation for an application stage.",
    },
    recordInterview: {
      tags: ["Applications"],
      description: "Record an interview against an application.",
    },
    addApplicationNote: {
      tags: ["Applications"],
      description: "Add a note to an application.",
    },
    listCandidates: {
      tags: ["Candidates"],
      description: "List candidates with optional filters.",
    },
    createCandidate: {
      tags: ["Candidates"],
      description: "Create a candidate.",
    },
    getCandidate: {
      tags: ["Candidates"],
      description: "Get candidate detail.",
    },
    updateCandidate: {
      tags: ["Candidates"],
      description: "Update candidate details.",
    },
    requestCandidateAccess: {
      tags: ["Candidate Portal"],
      description:
        "Request a Candidate Access Session challenge (OTP/magic token) for an email. Unauthenticated; the portal automation Actor is recorded as technical author.",
    },
    verifyCandidateAccess: {
      tags: ["Candidate Portal"],
      description:
        "Verify a Candidate Access Session challenge and issue a session token. Creates the Candidate on first verification with a non-empty name; reuses the existing Candidate by email otherwise.",
    },
    revokeCandidateAccessSession: {
      tags: ["Candidate Portal"],
      description:
        "Revoke the Candidate Access Session presented as a Bearer token.",
    },
    getLastCandidateAccessChallenge: {
      tags: ["Candidate Portal"],
      description:
        "Read back the last captured access challenge (email/token/expiry). Demo and test convenience only; not available without a capturing delivery double.",
    },
    getJobApplyProjection: {
      tags: ["Candidate Portal"],
      description:
        "Get an open Job's apply projection (title and Screening Questions) for a Candidate Access Session holder. Screening Questions omit eliminatory and passingOptionIds.",
    },
    createCandidateApplication: {
      tags: ["Candidate Portal"],
      description:
        "Create an Application for the session Candidate on an open Job. Delegates to the same domain rules as the Recruiter createApplication, including screening-answer validation and eliminatory knockout.",
    },
    listMyApplications: {
      tags: ["Candidate Portal"],
      description:
        "List the session Candidate's own Applications with a human-facing status label; omits Stage names and transition history.",
    },
    getMyApplication: {
      tags: ["Candidate Portal"],
      description:
        "Get one of the session Candidate's own Applications, including Resume Snapshot and submitted screening answers.",
    },
    listJobs: {
      tags: ["Jobs"],
      description: "List jobs with optional filters.",
    },
    createJob: {
      tags: ["Jobs"],
      description: "Create a job in draft status.",
    },
    getJob: {
      tags: ["Jobs"],
      description: "Get job detail.",
    },
    updateJobDetails: {
      tags: ["Jobs"],
      description: "Update a job title and description.",
    },
    openJob: {
      tags: ["Jobs"],
      description: "Open a draft or closed job.",
    },
    closeJob: {
      tags: ["Jobs"],
      description: "Close an open job.",
    },
    reopenJob: {
      tags: ["Jobs"],
      description: "Reopen a closed job.",
    },
    reconfigureHiringProcess: {
      tags: ["Jobs"],
      description: "Replace the hiring process stages for a job.",
    },
    reconfigureEvaluationRubric: {
      tags: ["Jobs"],
      description: "Replace the evaluation rubric for a job.",
    },
    updateJobBasics: {
      tags: ["Jobs"],
      description: "Update the Basics Job Section.",
    },
    updateJobRoleDetails: {
      tags: ["Jobs"],
      description: "Update the Role details Job Section.",
    },
    updateJobLocationWorkMode: {
      tags: ["Jobs"],
      description: "Update the Location & work mode Job Section.",
    },
    updateJobCompensation: {
      tags: ["Jobs"],
      description: "Update the Compensation Job Section.",
    },
    updateJobRequisition: {
      tags: ["Jobs"],
      description: "Update the Requisition Job Section.",
    },
    updateJobHiringTeam: {
      tags: ["Jobs"],
      description: "Update the Hiring team Job Section.",
    },
    updateJobCandidateForm: {
      tags: ["Jobs"],
      description: "Update the Candidate form Job Section.",
    },
    listJobTemplates: {
      tags: ["Job Templates"],
      description: "List Job Templates.",
    },
    createJobTemplate: {
      tags: ["Job Templates"],
      description: "Create a Job Template with a catalog name.",
    },
    getJobTemplate: {
      tags: ["Job Templates"],
      description: "Get Job Template detail.",
    },
    createJobTemplateFromJob: {
      tags: ["Job Templates"],
      description: "Create a Job Template by copying section blueprint from a Job.",
    },
    createJobFromTemplate: {
      tags: ["Jobs"],
      description: "Create a draft Job by copying section blueprint from a Job Template.",
    },
    duplicateJob: {
      tags: ["Jobs"],
      description: "Duplicate a Job into a new draft with a new title.",
    },
    updateJobTemplateBasics: {
      tags: ["Job Templates"],
      description: "Update the Basics Job Section on a Job Template.",
    },
    updateJobTemplateRoleDetails: {
      tags: ["Job Templates"],
      description: "Update the Role details Job Section on a Job Template.",
    },
    updateJobTemplateLocationWorkMode: {
      tags: ["Job Templates"],
      description: "Update the Location & work mode Job Section on a Job Template.",
    },
    updateJobTemplateCompensation: {
      tags: ["Job Templates"],
      description: "Update the Compensation Job Section on a Job Template.",
    },
    updateJobTemplateRequisition: {
      tags: ["Job Templates"],
      description: "Update the Requisition Job Section on a Job Template.",
    },
    updateJobTemplateHiringTeam: {
      tags: ["Job Templates"],
      description: "Update the Hiring team Job Section on a Job Template.",
    },
    updateJobTemplateCandidateForm: {
      tags: ["Job Templates"],
      description: "Update the Candidate form Job Section on a Job Template.",
    },
    reconfigureJobTemplateHiringProcess: {
      tags: ["Job Templates"],
      description: "Replace the hiring process stages for a Job Template.",
    },
    reconfigureJobTemplateEvaluationRubric: {
      tags: ["Job Templates"],
      description: "Replace the evaluation rubric for a Job Template.",
    },
  };

function annotateOpenApiOperations(document: {
  paths: Record<string, Record<string, Record<string, unknown>>>;
}): void {
  for (const pathItem of Object.values(document.paths)) {
    for (const operation of Object.values(pathItem)) {
      const operationId = operation.operationId;
      if (typeof operationId !== "string") {
        continue;
      }
      const docs = OPERATION_DOCS[operationId];
      if (docs === undefined) {
        throw new Error(`missing OpenAPI docs for operation ${operationId}`);
      }
      operation.tags = docs.tags;
      operation.description = docs.description;
    }
  }
}

export function buildOpenApiDocument(): Record<string, unknown> {
  const document = {
    openapi: "3.1.0",
    info: {
      title: "BE ATS API",
      version: "0.2.0",
      description:
        "Academic ATS backend for synthetic data only. Not suitable for real personal data or regulatory compliance.",
      contact: {
        name: "BE ATS",
        url: "http://127.0.0.1:3000",
      },
    },
    servers: [{ url: "http://127.0.0.1:3000" }],
    tags: [
      { name: "Jobs" },
      { name: "Job Templates" },
      { name: "Candidates" },
      { name: "Applications" },
      { name: "Candidate Portal" },
      { name: "Audit" },
    ],
    "x-examples": OPENAPI_EXAMPLES,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
        },
        candidateAccessSession: {
          type: "http",
          scheme: "bearer",
          description:
            "Candidate Access Session token, distinct from Recruiter/automation bearerAuth Actor tokens.",
        },
      },
    },
    paths: {
      "/v1/audit-entries": {
        get: {
          operationId: "listAuditEntries",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "occurredFrom",
              in: "query",
              required: false,
              schema: Type.String({ format: "date-time" }),
            },
            {
              name: "occurredTo",
              in: "query",
              required: false,
              schema: Type.String({ format: "date-time" }),
            },
            {
              name: "actorId",
              in: "query",
              required: false,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "actorType",
              in: "query",
              required: false,
              schema: Type.Union([
                Type.Literal("recruiter"),
                Type.Literal("automation"),
              ]),
            },
            {
              name: "operationName",
              in: "query",
              required: false,
              schema: Type.String({ minLength: 1 }),
            },
            {
              name: "resourceType",
              in: "query",
              required: false,
              schema: Type.String({ minLength: 1 }),
            },
            {
              name: "resourceId",
              in: "query",
              required: false,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "result",
              in: "query",
              required: false,
              schema: Type.Union([
                Type.Literal("succeeded"),
                Type.Literal("rejected"),
              ]),
            },
            {
              name: "correlationId",
              in: "query",
              required: false,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "limit",
              in: "query",
              required: false,
              schema: Type.String({ pattern: "^(?:[1-9]|[1-9][0-9]|100)$" }),
            },
            {
              name: "cursor",
              in: "query",
              required: false,
              schema: Type.String({ minLength: 1 }),
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          responses: {
            "200": {
              description: "Audit Entry list page",
              headers: {
                "Correlation-Id": uuidHeader,
              },
              content: {
                "application/json": {
                  schema: listAuditEntriesRouteContract.response[200],
                },
              },
            },
            "400": {
              description: "Bad Request",
              content: {
                "application/problem+json": {
                  schema: listAuditEntriesRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthorized",
              content: {
                "application/problem+json": {
                  schema: listAuditEntriesRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: listAuditEntriesRouteContract.response[403],
                },
              },
            },
          },
        },
      },
      "/v1/applications": {
        get: {
          operationId: "listApplications",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "jobId",
              in: "query",
              required: false,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "candidateId",
              in: "query",
              required: false,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "status",
              in: "query",
              required: false,
              schema: Type.Union([
                Type.Literal("active"),
                Type.Literal("hired"),
                Type.Literal("rejected"),
                Type.Literal("withdrawn"),
              ]),
            },
            {
              name: "currentStageId",
              in: "query",
              required: false,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "limit",
              in: "query",
              required: false,
              schema: Type.String({ pattern: "^(?:[1-9]|[1-9][0-9]|100)$" }),
            },
            {
              name: "cursor",
              in: "query",
              required: false,
              schema: Type.String({ minLength: 1 }),
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          responses: {
            "200": {
              description: "Application list page",
              headers: {
                "Correlation-Id": uuidHeader,
              },
              content: {
                "application/json": {
                  schema: listApplicationsRouteContract.response[200],
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: listApplicationsRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: listApplicationsRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: listApplicationsRouteContract.response[403],
                },
              },
            },
          },
        },
        post: {
          operationId: "createApplication",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: createApplicationRouteContract.body,
                example: OPENAPI_EXAMPLES.createApplicationRequest,
                examples: {
                  active: {
                    summary: "Active Application with screening answers",
                    value: OPENAPI_EXAMPLES.createApplicationRequest,
                  },
                  knockoutRejected: {
                    summary:
                      "Screening knockout persists Application as rejected",
                    value: OPENAPI_EXAMPLES.createApplicationKnockoutRequest,
                  },
                },
              },
            },
          },
          responses: {
            "201": {
              description: "Application created",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                Location: stringHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: createApplicationRouteContract.response[201],
                  example: OPENAPI_EXAMPLES.createApplicationResponse,
                  examples: {
                    active: {
                      summary: "Active Application",
                      value: OPENAPI_EXAMPLES.createApplicationResponse,
                    },
                    knockoutRejected: {
                      summary: "Knockout-rejected Application",
                      value: OPENAPI_EXAMPLES.createApplicationKnockoutResponse,
                    },
                  },
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: createApplicationRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: createApplicationRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: createApplicationRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not found",
              content: {
                "application/problem+json": {
                  schema: createApplicationRouteContract.response[404],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema: createApplicationRouteContract.response[409],
                },
              },
            },
          },
        },
      },
      "/v1/applications/{applicationId}": {
        get: {
          operationId: "getApplication",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "applicationId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          responses: {
            "200": {
              description: "Application detail",
              headers: {
                "Correlation-Id": uuidHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: getApplicationRouteContract.response[200],
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: getApplicationRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: getApplicationRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: getApplicationRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not found",
              content: {
                "application/problem+json": {
                  schema: getApplicationRouteContract.response[404],
                },
              },
            },
          },
        },
      },
      "/v1/applications/{applicationId}/move": {
        post: {
          operationId: "moveApplication",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "applicationId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "If-Match",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: moveApplicationRouteContract.body,
              },
            },
          },
          responses: {
            "200": {
              description: "Application moved",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: moveApplicationRouteContract.response[200],
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: moveApplicationRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: moveApplicationRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: moveApplicationRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not found",
              content: {
                "application/problem+json": {
                  schema: moveApplicationRouteContract.response[404],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema: moveApplicationRouteContract.response[409],
                },
              },
            },
            "412": {
              description: "Precondition Failed",
              content: {
                "application/problem+json": {
                  schema: moveApplicationRouteContract.response[412],
                },
              },
            },
            "428": {
              description: "Precondition Required",
              content: {
                "application/problem+json": {
                  schema: moveApplicationRouteContract.response[428],
                },
              },
            },
          },
        },
      },
      "/v1/applications/{applicationId}/hire": {
        post: buildApplicationStatusChangeOpenApi({
          operationId: "hireApplication",
          body: HireApplicationBodySchema,
          description: "Application hired",
        }),
      },
      "/v1/applications/{applicationId}/reject": {
        post: buildApplicationStatusChangeOpenApi({
          operationId: "rejectApplication",
          body: RejectApplicationBodySchema,
          description: "Application rejected",
        }),
      },
      "/v1/applications/{applicationId}/withdraw": {
        post: buildApplicationStatusChangeOpenApi({
          operationId: "withdrawApplication",
          body: WithdrawApplicationBodySchema,
          description: "Application withdrawn",
        }),
      },
      "/v1/applications/{applicationId}/reopen": {
        post: buildApplicationStatusChangeOpenApi({
          operationId: "reopenApplication",
          body: ReopenApplicationBodySchema,
          description: "Application reopened",
        }),
      },
      "/v1/applications/{applicationId}/evaluations": {
        post: {
          operationId: "submitEvaluation",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "applicationId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "If-Match",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: submitEvaluationRouteContract.body,
              },
            },
          },
          responses: {
            "201": {
              description: "Evaluation created",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                Location: stringHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: submitEvaluationRouteContract.response[201],
                },
              },
            },
            "400": {
              description: "Bad Request",
              content: {
                "application/problem+json": {
                  schema: submitEvaluationRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthorized",
              content: {
                "application/problem+json": {
                  schema: submitEvaluationRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: submitEvaluationRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not Found",
              content: {
                "application/problem+json": {
                  schema: submitEvaluationRouteContract.response[404],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema: submitEvaluationRouteContract.response[409],
                },
              },
            },
            "412": {
              description: "Precondition Failed",
              content: {
                "application/problem+json": {
                  schema: submitEvaluationRouteContract.response[412],
                },
              },
            },
            "428": {
              description: "Precondition Required",
              content: {
                "application/problem+json": {
                  schema: submitEvaluationRouteContract.response[428],
                },
              },
            },
          },
        },
      },
      "/v1/applications/{applicationId}/interviews": {
        post: {
          operationId: "recordInterview",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "applicationId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "If-Match",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: recordInterviewRouteContract.body,
              },
            },
          },
          responses: {
            "201": {
              description: "Interview Record created",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                Location: stringHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: recordInterviewRouteContract.response[201],
                },
              },
            },
            "400": {
              description: "Bad Request",
              content: {
                "application/problem+json": {
                  schema: recordInterviewRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthorized",
              content: {
                "application/problem+json": {
                  schema: recordInterviewRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: recordInterviewRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not Found",
              content: {
                "application/problem+json": {
                  schema: recordInterviewRouteContract.response[404],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema: recordInterviewRouteContract.response[409],
                },
              },
            },
            "412": {
              description: "Precondition Failed",
              content: {
                "application/problem+json": {
                  schema: recordInterviewRouteContract.response[412],
                },
              },
            },
            "428": {
              description: "Precondition Required",
              content: {
                "application/problem+json": {
                  schema: recordInterviewRouteContract.response[428],
                },
              },
            },
          },
        },
      },
      "/v1/applications/{applicationId}/notes": {
        post: {
          operationId: "addApplicationNote",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "applicationId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "If-Match",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: addApplicationNoteRouteContract.body,
              },
            },
          },
          responses: {
            "201": {
              description: "Application Note created",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                Location: stringHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: addApplicationNoteRouteContract.response[201],
                },
              },
            },
            "400": {
              description: "Bad Request",
              content: {
                "application/problem+json": {
                  schema: addApplicationNoteRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthorized",
              content: {
                "application/problem+json": {
                  schema: addApplicationNoteRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: addApplicationNoteRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not Found",
              content: {
                "application/problem+json": {
                  schema: addApplicationNoteRouteContract.response[404],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema: addApplicationNoteRouteContract.response[409],
                },
              },
            },
            "412": {
              description: "Precondition Failed",
              content: {
                "application/problem+json": {
                  schema: addApplicationNoteRouteContract.response[412],
                },
              },
            },
            "428": {
              description: "Precondition Required",
              content: {
                "application/problem+json": {
                  schema: addApplicationNoteRouteContract.response[428],
                },
              },
            },
          },
        },
      },
      "/v1/candidates": {
        get: {
          operationId: "listCandidates",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "q",
              in: "query",
              required: false,
              schema: Type.String({ minLength: 1 }),
            },
            {
              name: "limit",
              in: "query",
              required: false,
              schema: Type.String({ pattern: "^(?:[1-9]|[1-9][0-9]|100)$" }),
            },
            {
              name: "cursor",
              in: "query",
              required: false,
              schema: Type.String({ minLength: 1 }),
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          responses: {
            "200": {
              description: "Candidate list page",
              headers: {
                "Correlation-Id": uuidHeader,
              },
              content: {
                "application/json": {
                  schema: listCandidatesRouteContract.response[200],
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: listCandidatesRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: listCandidatesRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: listCandidatesRouteContract.response[403],
                },
              },
            },
          },
        },
        post: {
          operationId: "createCandidate",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              schema: Type.String({ minLength: 1 }),
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: createCandidateRouteContract.body,
                example: OPENAPI_EXAMPLES.createCandidateRequest,
              },
            },
          },
          responses: {
            "201": {
              description: "Candidate created",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                Location: stringHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: createCandidateRouteContract.response[201],
                  example: OPENAPI_EXAMPLES.createCandidateResponse,
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: createCandidateRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: createCandidateRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: createCandidateRouteContract.response[403],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema: createCandidateRouteContract.response[409],
                },
              },
            },
          },
        },
      },
      "/v1/candidates/{candidateId}": {
        get: {
          operationId: "getCandidate",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "candidateId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          responses: {
            "200": {
              description: "Candidate detail",
              headers: {
                "Correlation-Id": uuidHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: getCandidateRouteContract.response[200],
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: getCandidateRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: getCandidateRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: getCandidateRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not found",
              content: {
                "application/problem+json": {
                  schema: getCandidateRouteContract.response[404],
                },
              },
            },
          },
        },
        patch: {
          operationId: "updateCandidate",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "candidateId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "If-Match",
              in: "header",
              required: true,
              schema: Type.String({ minLength: 1 }),
            },
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              schema: Type.String({ minLength: 1 }),
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: updateCandidateRouteContract.body,
              },
            },
          },
          responses: {
            "200": {
              description: "Candidate updated",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: updateCandidateRouteContract.response[200],
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: updateCandidateRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: updateCandidateRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: updateCandidateRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not found",
              content: {
                "application/problem+json": {
                  schema: updateCandidateRouteContract.response[404],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema: updateCandidateRouteContract.response[409],
                },
              },
            },
            "412": {
              description: "Precondition Failed",
              content: {
                "application/problem+json": {
                  schema: updateCandidateRouteContract.response[412],
                },
              },
            },
            "428": {
              description: "Precondition Required",
              content: {
                "application/problem+json": {
                  schema: updateCandidateRouteContract.response[428],
                },
              },
            },
          },
        },
      },
      "/v1/jobs": {
        get: {
          operationId: "listJobs",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "status",
              in: "query",
              required: false,
              schema: Type.Union([
                Type.Literal("draft"),
                Type.Literal("open"),
                Type.Literal("closed"),
              ]),
            },
            {
              name: "limit",
              in: "query",
              required: false,
              schema: Type.String({ pattern: "^(?:[1-9]|[1-9][0-9]|100)$" }),
            },
            {
              name: "cursor",
              in: "query",
              required: false,
              schema: Type.String({ minLength: 1 }),
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          responses: {
            "200": {
              description: "Job list page",
              headers: {
                "Correlation-Id": uuidHeader,
              },
              content: {
                "application/json": {
                  schema: listJobsRouteContract.response[200],
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: listJobsRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: listJobsRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: listJobsRouteContract.response[403],
                },
              },
            },
          },
        },
        post: {
          operationId: "createJob",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: createJobRouteContract.body,
                example: OPENAPI_EXAMPLES.createJobRequest,
              },
            },
          },
          responses: {
            "201": {
              description: "Created Job",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                Location: stringHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: createJobRouteContract.response[201],
                  example: OPENAPI_EXAMPLES.createJobResponse,
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: createJobRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: createJobRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: createJobRouteContract.response[403],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema: createJobRouteContract.response[409],
                },
              },
            },
          },
        },
      },
      "/v1/jobs/{jobId}": {
        get: {
          operationId: "getJob",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "jobId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          responses: {
            "200": {
              description: "Job detail",
              headers: {
                "Correlation-Id": uuidHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: getJobRouteContract.response[200],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: getJobRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: getJobRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not found",
              content: {
                "application/problem+json": {
                  schema: getJobRouteContract.response[404],
                },
              },
            },
          },
        },
        patch: {
          operationId: "updateJobDetails",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "jobId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "If-Match",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: updateJobDetailsRouteContract.body,
              },
            },
          },
          responses: {
            "200": {
              description: "Updated Job",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: updateJobDetailsRouteContract.response[200],
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: updateJobDetailsRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: updateJobDetailsRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: updateJobDetailsRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not found",
              content: {
                "application/problem+json": {
                  schema: updateJobDetailsRouteContract.response[404],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema: updateJobDetailsRouteContract.response[409],
                },
              },
            },
            "412": {
              description: "Precondition Failed",
              content: {
                "application/problem+json": {
                  schema: updateJobDetailsRouteContract.response[412],
                },
              },
            },
            "428": {
              description: "Precondition Required",
              content: {
                "application/problem+json": {
                  schema: updateJobDetailsRouteContract.response[428],
                },
              },
            },
          },
        },
      },
      "/v1/jobs/{jobId}/open": {
        post: buildJobStatusTransitionOpenApi("openJob"),
      },
      "/v1/jobs/{jobId}/close": {
        post: buildJobStatusTransitionOpenApi("closeJob"),
      },
      "/v1/jobs/{jobId}/reopen": {
        post: buildJobStatusTransitionOpenApi("reopenJob"),
      },
      "/v1/jobs/{jobId}/hiring-process": {
        put: {
          operationId: "reconfigureHiringProcess",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "jobId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "If-Match",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: reconfigureHiringProcessRouteContract.body,
              },
            },
          },
          responses: {
            "200": {
              description: "Updated Hiring Process",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: reconfigureHiringProcessRouteContract.response[200],
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: reconfigureHiringProcessRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: reconfigureHiringProcessRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: reconfigureHiringProcessRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not found",
              content: {
                "application/problem+json": {
                  schema: reconfigureHiringProcessRouteContract.response[404],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema: reconfigureHiringProcessRouteContract.response[409],
                },
              },
            },
            "412": {
              description: "Precondition failed",
              content: {
                "application/problem+json": {
                  schema: reconfigureHiringProcessRouteContract.response[412],
                },
              },
            },
            "428": {
              description: "Precondition required",
              content: {
                "application/problem+json": {
                  schema: reconfigureHiringProcessRouteContract.response[428],
                },
              },
            },
          },
        },
      },
      "/v1/jobs/{jobId}/evaluation-rubric": {
        put: {
          operationId: "reconfigureEvaluationRubric",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "jobId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "If-Match",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: reconfigureEvaluationRubricRouteContract.body,
              },
            },
          },
          responses: {
            "200": {
              description: "Updated Evaluation Rubric",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: reconfigureEvaluationRubricRouteContract.response[200],
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: reconfigureEvaluationRubricRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: reconfigureEvaluationRubricRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: reconfigureEvaluationRubricRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not found",
              content: {
                "application/problem+json": {
                  schema: reconfigureEvaluationRubricRouteContract.response[404],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema: reconfigureEvaluationRubricRouteContract.response[409],
                },
              },
            },
            "412": {
              description: "Precondition failed",
              content: {
                "application/problem+json": {
                  schema: reconfigureEvaluationRubricRouteContract.response[412],
                },
              },
            },
            "428": {
              description: "Precondition required",
              content: {
                "application/problem+json": {
                  schema: reconfigureEvaluationRubricRouteContract.response[428],
                },
              },
            },
          },
        },
      },
      "/v1/jobs/{jobId}/basics": {
        put: buildJobSectionMutationOpenApi({
          operationId: "updateJobBasics",
          description: "Updated Basics Job Section",
          body: updateJobBasicsRouteContract.body,
          example: OPENAPI_EXAMPLES.updateJobBasicsRequest,
          responseExample: OPENAPI_EXAMPLES.updateJobBasicsResponse,
          responses: updateJobBasicsRouteContract.response,
        }),
      },
      "/v1/jobs/{jobId}/role-details": {
        put: buildJobSectionMutationOpenApi({
          operationId: "updateJobRoleDetails",
          description: "Updated Role details Job Section",
          body: updateJobRoleDetailsRouteContract.body,
          example: OPENAPI_EXAMPLES.updateJobRoleDetailsRequest,
          responseExample: OPENAPI_EXAMPLES.updateJobRoleDetailsResponse,
          responses: updateJobRoleDetailsRouteContract.response,
        }),
      },
      "/v1/jobs/{jobId}/location-work-mode": {
        put: buildJobSectionMutationOpenApi({
          operationId: "updateJobLocationWorkMode",
          description: "Updated Location & work mode Job Section",
          body: updateJobLocationWorkModeRouteContract.body,
          example: OPENAPI_EXAMPLES.updateJobLocationWorkModeRequest,
          responseExample: OPENAPI_EXAMPLES.updateJobLocationWorkModeResponse,
          responses: updateJobLocationWorkModeRouteContract.response,
        }),
      },
      "/v1/jobs/{jobId}/compensation": {
        put: buildJobSectionMutationOpenApi({
          operationId: "updateJobCompensation",
          description: "Updated Compensation Job Section",
          body: updateJobCompensationRouteContract.body,
          example: OPENAPI_EXAMPLES.updateJobCompensationRequest,
          responseExample: OPENAPI_EXAMPLES.updateJobCompensationResponse,
          responses: updateJobCompensationRouteContract.response,
        }),
      },
      "/v1/jobs/{jobId}/requisition": {
        put: buildJobSectionMutationOpenApi({
          operationId: "updateJobRequisition",
          description: "Updated Requisition Job Section",
          body: updateJobRequisitionRouteContract.body,
          example: OPENAPI_EXAMPLES.updateJobRequisitionRequest,
          responseExample: OPENAPI_EXAMPLES.updateJobRequisitionResponse,
          responses: updateJobRequisitionRouteContract.response,
        }),
      },
      "/v1/jobs/{jobId}/hiring-team": {
        put: buildJobSectionMutationOpenApi({
          operationId: "updateJobHiringTeam",
          description: "Updated Hiring team Job Section",
          body: updateJobHiringTeamRouteContract.body,
          example: OPENAPI_EXAMPLES.updateJobHiringTeamRequest,
          responseExample: OPENAPI_EXAMPLES.updateJobHiringTeamResponse,
          responses: updateJobHiringTeamRouteContract.response,
        }),
      },
      "/v1/jobs/{jobId}/candidate-form": {
        put: buildJobSectionMutationOpenApi({
          operationId: "updateJobCandidateForm",
          description: "Updated Candidate form Job Section",
          body: updateJobCandidateFormRouteContract.body,
          example: OPENAPI_EXAMPLES.updateJobCandidateFormRequest,
          responseExample: OPENAPI_EXAMPLES.updateJobCandidateFormResponse,
          responses: updateJobCandidateFormRouteContract.response,
        }),
      },
      "/v1/jobs/from-template": {
        post: {
          operationId: "createJobFromTemplate",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: createJobFromTemplateRouteContract.body,
                example: OPENAPI_EXAMPLES.createJobFromTemplateRequest,
              },
            },
          },
          responses: {
            "201": {
              description: "Created Job from Job Template",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                Location: stringHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: createJobFromTemplateRouteContract.response[201],
                  example: OPENAPI_EXAMPLES.createJobFromTemplateResponse,
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: createJobFromTemplateRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: createJobFromTemplateRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: createJobFromTemplateRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not found",
              content: {
                "application/problem+json": {
                  schema: createJobFromTemplateRouteContract.response[404],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema: createJobFromTemplateRouteContract.response[409],
                },
              },
            },
          },
        },
      },
      "/v1/jobs/{jobId}/duplicate": {
        post: {
          operationId: "duplicateJob",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "jobId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: duplicateJobRouteContract.body,
                example: OPENAPI_EXAMPLES.duplicateJobRequest,
              },
            },
          },
          responses: {
            "201": {
              description: "Duplicated Job",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                Location: stringHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: duplicateJobRouteContract.response[201],
                  example: OPENAPI_EXAMPLES.duplicateJobResponse,
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: duplicateJobRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: duplicateJobRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: duplicateJobRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not found",
              content: {
                "application/problem+json": {
                  schema: duplicateJobRouteContract.response[404],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema: duplicateJobRouteContract.response[409],
                },
              },
            },
          },
        },
      },
      "/v1/job-templates": {
        get: {
          operationId: "listJobTemplates",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "limit",
              in: "query",
              required: false,
              schema: Type.String({ pattern: "^(?:[1-9]|[1-9][0-9]|100)$" }),
            },
            {
              name: "cursor",
              in: "query",
              required: false,
              schema: Type.String({ minLength: 1 }),
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          responses: {
            "200": {
              description: "Job Template list page",
              headers: {
                "Correlation-Id": uuidHeader,
              },
              content: {
                "application/json": {
                  schema: listJobTemplatesRouteContract.response[200],
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: listJobTemplatesRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: listJobTemplatesRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: listJobTemplatesRouteContract.response[403],
                },
              },
            },
          },
        },
        post: {
          operationId: "createJobTemplate",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: createJobTemplateRouteContract.body,
                example: OPENAPI_EXAMPLES.createJobTemplateRequest,
              },
            },
          },
          responses: {
            "201": {
              description: "Created Job Template",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                Location: stringHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: createJobTemplateRouteContract.response[201],
                  example: OPENAPI_EXAMPLES.createJobTemplateResponse,
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: createJobTemplateRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: createJobTemplateRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: createJobTemplateRouteContract.response[403],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema: createJobTemplateRouteContract.response[409],
                },
              },
            },
          },
        },
      },
      "/v1/job-templates/from-job": {
        post: {
          operationId: "createJobTemplateFromJob",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: createJobTemplateFromJobRouteContract.body,
                example: OPENAPI_EXAMPLES.createJobTemplateFromJobRequest,
              },
            },
          },
          responses: {
            "201": {
              description: "Created Job Template from Job",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                Location: stringHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: createJobTemplateFromJobRouteContract.response[201],
                  example: OPENAPI_EXAMPLES.createJobTemplateFromJobResponse,
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: createJobTemplateFromJobRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: createJobTemplateFromJobRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: createJobTemplateFromJobRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not found",
              content: {
                "application/problem+json": {
                  schema: createJobTemplateFromJobRouteContract.response[404],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema: createJobTemplateFromJobRouteContract.response[409],
                },
              },
            },
          },
        },
      },
      "/v1/job-templates/{templateId}": {
        get: {
          operationId: "getJobTemplate",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "templateId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          responses: {
            "200": {
              description: "Job Template detail",
              headers: {
                "Correlation-Id": uuidHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: getJobTemplateRouteContract.response[200],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema: getJobTemplateRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema: getJobTemplateRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not found",
              content: {
                "application/problem+json": {
                  schema: getJobTemplateRouteContract.response[404],
                },
              },
            },
          },
        },
      },
      "/v1/job-templates/{templateId}/basics": {
        put: buildJobTemplateSectionMutationOpenApi({
          operationId: "updateJobTemplateBasics",
          description: "Updated Basics Job Section on Job Template",
          body: updateJobTemplateBasicsRouteContract.body,
          example: OPENAPI_EXAMPLES.updateJobTemplateBasicsRequest,
          responseExample: OPENAPI_EXAMPLES.updateJobTemplateBasicsResponse,
          responses: updateJobTemplateBasicsRouteContract.response,
        }),
      },
      "/v1/job-templates/{templateId}/role-details": {
        put: buildJobTemplateSectionMutationOpenApi({
          operationId: "updateJobTemplateRoleDetails",
          description: "Updated Role details Job Section on Job Template",
          body: updateJobTemplateRoleDetailsRouteContract.body,
          example: OPENAPI_EXAMPLES.updateJobTemplateRoleDetailsRequest,
          responseExample:
            OPENAPI_EXAMPLES.updateJobTemplateRoleDetailsResponse,
          responses: updateJobTemplateRoleDetailsRouteContract.response,
        }),
      },
      "/v1/job-templates/{templateId}/location-work-mode": {
        put: buildJobTemplateSectionMutationOpenApi({
          operationId: "updateJobTemplateLocationWorkMode",
          description:
            "Updated Location & work mode Job Section on Job Template",
          body: updateJobTemplateLocationWorkModeRouteContract.body,
          example: OPENAPI_EXAMPLES.updateJobTemplateLocationWorkModeRequest,
          responseExample:
            OPENAPI_EXAMPLES.updateJobTemplateLocationWorkModeResponse,
          responses: updateJobTemplateLocationWorkModeRouteContract.response,
        }),
      },
      "/v1/job-templates/{templateId}/compensation": {
        put: buildJobTemplateSectionMutationOpenApi({
          operationId: "updateJobTemplateCompensation",
          description: "Updated Compensation Job Section on Job Template",
          body: updateJobTemplateCompensationRouteContract.body,
          example: OPENAPI_EXAMPLES.updateJobTemplateCompensationRequest,
          responseExample:
            OPENAPI_EXAMPLES.updateJobTemplateCompensationResponse,
          responses: updateJobTemplateCompensationRouteContract.response,
        }),
      },
      "/v1/job-templates/{templateId}/requisition": {
        put: buildJobTemplateSectionMutationOpenApi({
          operationId: "updateJobTemplateRequisition",
          description: "Updated Requisition Job Section on Job Template",
          body: updateJobTemplateRequisitionRouteContract.body,
          example: OPENAPI_EXAMPLES.updateJobTemplateRequisitionRequest,
          responseExample:
            OPENAPI_EXAMPLES.updateJobTemplateRequisitionResponse,
          responses: updateJobTemplateRequisitionRouteContract.response,
        }),
      },
      "/v1/job-templates/{templateId}/hiring-team": {
        put: buildJobTemplateSectionMutationOpenApi({
          operationId: "updateJobTemplateHiringTeam",
          description: "Updated Hiring team Job Section on Job Template",
          body: updateJobTemplateHiringTeamRouteContract.body,
          example: OPENAPI_EXAMPLES.updateJobTemplateHiringTeamRequest,
          responseExample:
            OPENAPI_EXAMPLES.updateJobTemplateHiringTeamResponse,
          responses: updateJobTemplateHiringTeamRouteContract.response,
        }),
      },
      "/v1/job-templates/{templateId}/candidate-form": {
        put: buildJobTemplateSectionMutationOpenApi({
          operationId: "updateJobTemplateCandidateForm",
          description: "Updated Candidate form Job Section on Job Template",
          body: updateJobTemplateCandidateFormRouteContract.body,
          example: OPENAPI_EXAMPLES.updateJobTemplateCandidateFormRequest,
          responseExample:
            OPENAPI_EXAMPLES.updateJobTemplateCandidateFormResponse,
          responses: updateJobTemplateCandidateFormRouteContract.response,
        }),
      },
      "/v1/job-templates/{templateId}/hiring-process": {
        put: {
          operationId: "reconfigureJobTemplateHiringProcess",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "templateId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "If-Match",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: reconfigureJobTemplateHiringProcessRouteContract.body,
                example:
                  OPENAPI_EXAMPLES.reconfigureJobTemplateHiringProcessRequest,
              },
            },
          },
          responses: {
            "200": {
              description: "Reconfigured Job Template hiring process",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema:
                    reconfigureJobTemplateHiringProcessRouteContract.response[200],
                  example:
                    OPENAPI_EXAMPLES.reconfigureJobTemplateHiringProcessResponse,
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema:
                    reconfigureJobTemplateHiringProcessRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema:
                    reconfigureJobTemplateHiringProcessRouteContract.response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema:
                    reconfigureJobTemplateHiringProcessRouteContract.response[403],
                },
              },
            },
            "404": {
              description: "Not found",
              content: {
                "application/problem+json": {
                  schema:
                    reconfigureJobTemplateHiringProcessRouteContract.response[404],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema:
                    reconfigureJobTemplateHiringProcessRouteContract.response[409],
                },
              },
            },
            "412": {
              description: "Precondition failed",
              content: {
                "application/problem+json": {
                  schema:
                    reconfigureJobTemplateHiringProcessRouteContract.response[412],
                },
              },
            },
            "428": {
              description: "Precondition required",
              content: {
                "application/problem+json": {
                  schema:
                    reconfigureJobTemplateHiringProcessRouteContract.response[428],
                },
              },
            },
          },
        },
      },
      "/v1/job-templates/{templateId}/evaluation-rubric": {
        put: {
          operationId: "reconfigureJobTemplateEvaluationRubric",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "templateId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "If-Match",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Delegated-Recruiter-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema:
                  reconfigureJobTemplateEvaluationRubricRouteContract.body,
                example:
                  OPENAPI_EXAMPLES.reconfigureJobTemplateEvaluationRubricRequest,
              },
            },
          },
          responses: {
            "200": {
              description: "Reconfigured Job Template evaluation rubric",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema:
                    reconfigureJobTemplateEvaluationRubricRouteContract
                      .response[200],
                  example:
                    OPENAPI_EXAMPLES.reconfigureJobTemplateEvaluationRubricResponse,
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema:
                    reconfigureJobTemplateEvaluationRubricRouteContract
                      .response[400],
                },
              },
            },
            "401": {
              description: "Unauthenticated",
              content: {
                "application/problem+json": {
                  schema:
                    reconfigureJobTemplateEvaluationRubricRouteContract
                      .response[401],
                },
              },
            },
            "403": {
              description: "Forbidden",
              content: {
                "application/problem+json": {
                  schema:
                    reconfigureJobTemplateEvaluationRubricRouteContract
                      .response[403],
                },
              },
            },
            "404": {
              description: "Not found",
              content: {
                "application/problem+json": {
                  schema:
                    reconfigureJobTemplateEvaluationRubricRouteContract
                      .response[404],
                },
              },
            },
            "409": {
              description: "Conflict",
              content: {
                "application/problem+json": {
                  schema:
                    reconfigureJobTemplateEvaluationRubricRouteContract
                      .response[409],
                },
              },
            },
            "412": {
              description: "Precondition failed",
              content: {
                "application/problem+json": {
                  schema:
                    reconfigureJobTemplateEvaluationRubricRouteContract
                      .response[412],
                },
              },
            },
            "428": {
              description: "Precondition required",
              content: {
                "application/problem+json": {
                  schema:
                    reconfigureJobTemplateEvaluationRubricRouteContract
                      .response[428],
                },
              },
            },
          },
        },
      },
      "/v1/candidate-access/request": {
        post: {
          operationId: "requestCandidateAccess",
          parameters: [
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: requestCandidateAccessRouteContract.body,
                example: OPENAPI_EXAMPLES.requestCandidateAccessRequest,
              },
            },
          },
          responses: {
            "201": {
              description: "Candidate Access Session challenge issued",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
              },
              content: {
                "application/json": {
                  schema: requestCandidateAccessRouteContract.response[201],
                  example: OPENAPI_EXAMPLES.requestCandidateAccessResponse,
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: requestCandidateAccessRouteContract.response[400],
                },
              },
            },
            "503": {
              description: "Portal automation Actor unavailable",
              content: {
                "application/problem+json": {
                  schema: requestCandidateAccessRouteContract.response[503],
                },
              },
            },
          },
        },
      },
      "/v1/candidate-access/verify": {
        post: {
          operationId: "verifyCandidateAccess",
          parameters: [
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: verifyCandidateAccessRouteContract.body,
                example: OPENAPI_EXAMPLES.verifyCandidateAccessRequest,
              },
            },
          },
          responses: {
            "201": {
              description: "Candidate Access Session issued",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
              },
              content: {
                "application/json": {
                  schema: verifyCandidateAccessRouteContract.response[201],
                  example: OPENAPI_EXAMPLES.verifyCandidateAccessResponse,
                },
              },
            },
            "400": {
              description: "Invalid or expired challenge",
              content: {
                "application/problem+json": {
                  schema: verifyCandidateAccessRouteContract.response[400],
                },
              },
            },
            "503": {
              description: "Portal automation Actor unavailable",
              content: {
                "application/problem+json": {
                  schema: verifyCandidateAccessRouteContract.response[503],
                },
              },
            },
          },
        },
      },
      "/v1/candidate-access/revoke": {
        post: {
          operationId: "revokeCandidateAccessSession",
          security: [{ candidateAccessSession: [] }],
          parameters: [
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: revokeCandidateAccessSessionRouteContract.body,
                example: {},
              },
            },
          },
          responses: {
            "200": {
              description: "Candidate Access Session revoked",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
              },
              content: {
                "application/json": {
                  schema: revokeCandidateAccessSessionRouteContract.response[200],
                  example: OPENAPI_EXAMPLES.revokeCandidateAccessSessionResponse,
                },
              },
            },
            "400": {
              description: "Idempotency-Key required",
              content: {
                "application/problem+json": {
                  schema: revokeCandidateAccessSessionRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Session invalid, expired, or missing",
              content: {
                "application/problem+json": {
                  schema: revokeCandidateAccessSessionRouteContract.response[401],
                },
              },
            },
            "503": {
              description: "Portal automation Actor unavailable",
              content: {
                "application/problem+json": {
                  schema: revokeCandidateAccessSessionRouteContract.response[503],
                },
              },
            },
          },
        },
      },
      "/v1/candidate-access/last-challenge": {
        get: {
          operationId: "getLastCandidateAccessChallenge",
          responses: {
            "200": {
              description:
                "Last captured access challenge (demo/test convenience only)",
              headers: {
                "Correlation-Id": uuidHeader,
              },
              content: {
                "application/json": {
                  schema: lastAccessChallengeRouteContract.response[200],
                  example: OPENAPI_EXAMPLES.lastAccessChallengeResponse,
                },
              },
            },
            "404": {
              description: "No access challenge captured yet",
              content: {
                "application/problem+json": {
                  schema: lastAccessChallengeRouteContract.response[404],
                },
              },
            },
          },
        },
      },
      "/v1/jobs/{jobId}/apply": {
        get: {
          operationId: "getJobApplyProjection",
          security: [{ candidateAccessSession: [] }],
          parameters: [
            {
              name: "jobId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          responses: {
            "200": {
              description:
                "Open Job apply projection (Screening Questions without eliminatory metadata)",
              headers: {
                "Correlation-Id": uuidHeader,
              },
              content: {
                "application/json": {
                  schema: getJobApplyProjectionRouteContract.response[200],
                  example: OPENAPI_EXAMPLES.jobApplyProjectionResponse,
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: getJobApplyProjectionRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Session invalid, expired, or missing",
              content: {
                "application/problem+json": {
                  schema: getJobApplyProjectionRouteContract.response[401],
                },
              },
            },
            "404": {
              description: "Job not found",
              content: {
                "application/problem+json": {
                  schema: getJobApplyProjectionRouteContract.response[404],
                },
              },
            },
            "409": {
              description: "Job is not open",
              content: {
                "application/problem+json": {
                  schema: getJobApplyProjectionRouteContract.response[409],
                },
              },
            },
            "503": {
              description: "Portal automation Actor unavailable",
              content: {
                "application/problem+json": {
                  schema: getJobApplyProjectionRouteContract.response[503],
                },
              },
            },
          },
        },
      },
      "/v1/candidate-applications": {
        post: {
          operationId: "createCandidateApplication",
          security: [{ candidateAccessSession: [] }],
          parameters: [
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              ...stringHeader,
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
            {
              name: "Causation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: createCandidateApplicationRouteContract.body,
                example: OPENAPI_EXAMPLES.createCandidateApplicationRequest,
                examples: {
                  active: {
                    summary: "Active Application with screening answers",
                    value: OPENAPI_EXAMPLES.createCandidateApplicationRequest,
                  },
                  knockoutRejected: {
                    summary:
                      "Screening knockout persists Application as rejected",
                    value:
                      OPENAPI_EXAMPLES.createCandidateApplicationKnockoutRequest,
                  },
                },
              },
            },
          },
          responses: {
            "201": {
              description: "Candidate Application created",
              headers: {
                "Correlation-Id": uuidHeader,
                "Operation-Id": uuidHeader,
                Location: stringHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: createCandidateApplicationRouteContract.response[201],
                  example: OPENAPI_EXAMPLES.createCandidateApplicationResponse,
                  examples: {
                    active: {
                      summary: "Active Application",
                      value: OPENAPI_EXAMPLES.createCandidateApplicationResponse,
                    },
                    knockoutRejected: {
                      summary: "Knockout-rejected Application",
                      value:
                        OPENAPI_EXAMPLES.createCandidateApplicationKnockoutResponse,
                    },
                  },
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: createCandidateApplicationRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Session invalid, expired, or missing",
              content: {
                "application/problem+json": {
                  schema: createCandidateApplicationRouteContract.response[401],
                },
              },
            },
            "404": {
              description: "Job not found",
              content: {
                "application/problem+json": {
                  schema: createCandidateApplicationRouteContract.response[404],
                },
              },
            },
            "409": {
              description: "Job not open or Application already exists",
              content: {
                "application/problem+json": {
                  schema: createCandidateApplicationRouteContract.response[409],
                },
              },
            },
            "503": {
              description: "Portal automation Actor unavailable",
              content: {
                "application/problem+json": {
                  schema: createCandidateApplicationRouteContract.response[503],
                },
              },
            },
          },
        },
      },
      "/v1/me/applications": {
        get: {
          operationId: "listMyApplications",
          security: [{ candidateAccessSession: [] }],
          parameters: [
            {
              name: "limit",
              in: "query",
              required: false,
              schema: Type.String({ pattern: "^(?:[1-9]|[1-9][0-9]|100)$" }),
            },
            {
              name: "cursor",
              in: "query",
              required: false,
              schema: Type.String({ minLength: 1 }),
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          responses: {
            "200": {
              description: "Session Candidate's own Application list page",
              headers: {
                "Correlation-Id": uuidHeader,
              },
              content: {
                "application/json": {
                  schema: listMyApplicationsRouteContract.response[200],
                  example: OPENAPI_EXAMPLES.listMyApplicationsResponse,
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: listMyApplicationsRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Session invalid, expired, or missing",
              content: {
                "application/problem+json": {
                  schema: listMyApplicationsRouteContract.response[401],
                },
              },
            },
            "503": {
              description: "Portal automation Actor unavailable",
              content: {
                "application/problem+json": {
                  schema: listMyApplicationsRouteContract.response[503],
                },
              },
            },
          },
        },
      },
      "/v1/me/applications/{applicationId}": {
        get: {
          operationId: "getMyApplication",
          security: [{ candidateAccessSession: [] }],
          parameters: [
            {
              name: "applicationId",
              in: "path",
              required: true,
              schema: Type.String({ format: "uuid" }),
            },
            {
              name: "Correlation-Id",
              in: "header",
              required: false,
              ...uuidHeader,
            },
          ],
          responses: {
            "200": {
              description:
                "Session Candidate's own Application detail (Resume Snapshot and answers)",
              headers: {
                "Correlation-Id": uuidHeader,
                ETag: stringHeader,
              },
              content: {
                "application/json": {
                  schema: getMyApplicationRouteContract.response[200],
                  example: OPENAPI_EXAMPLES.getMyApplicationResponse,
                  examples: {
                    active: {
                      summary: "Active Application",
                      value: OPENAPI_EXAMPLES.getMyApplicationResponse,
                    },
                    knockoutRejected: {
                      summary: "Knockout-rejected Application",
                      value: OPENAPI_EXAMPLES.getMyApplicationKnockoutResponse,
                    },
                  },
                },
              },
            },
            "400": {
              description: "Invalid input",
              content: {
                "application/problem+json": {
                  schema: getMyApplicationRouteContract.response[400],
                },
              },
            },
            "401": {
              description: "Session invalid, expired, or missing",
              content: {
                "application/problem+json": {
                  schema: getMyApplicationRouteContract.response[401],
                },
              },
            },
            "404": {
              description: "Application not found or not owned by session",
              content: {
                "application/problem+json": {
                  schema: getMyApplicationRouteContract.response[404],
                },
              },
            },
            "503": {
              description: "Portal automation Actor unavailable",
              content: {
                "application/problem+json": {
                  schema: getMyApplicationRouteContract.response[503],
                },
              },
            },
          },
        },
      },
    },
  };
  annotateOpenApiOperations(document);
  return document;
}
