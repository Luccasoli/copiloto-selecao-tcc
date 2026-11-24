import { Type, type Static } from "@sinclair/typebox";

import {
  ApplicationDetailRepresentationSchema,
  CandidateRepresentationSchema,
  JobRepresentationSchema,
  JobTemplateRepresentationSchema,
} from "./commands.js";

export const ListJobsQuerySchema = Type.Object(
  {
    type: Type.Literal("listJobs"),
    status: Type.Optional(
      Type.Union([
        Type.Literal("draft"),
        Type.Literal("open"),
        Type.Literal("closed"),
      ]),
    ),
    limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
    cursor: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

export type ListJobsQuery = Static<typeof ListJobsQuerySchema>;

export const GetJobQuerySchema = Type.Object(
  {
    type: Type.Literal("getJob"),
    jobId: Type.String({ format: "uuid" }),
  },
  { additionalProperties: false },
);

export type GetJobQuery = Static<typeof GetJobQuerySchema>;

const ApplyProjectionScreeningQuestionSchema = Type.Union([
  Type.Object(
    {
      id: Type.String({ format: "uuid" }),
      prompt: Type.String(),
      position: Type.Integer({ minimum: 0 }),
      kind: Type.Literal("free_text"),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      id: Type.String({ format: "uuid" }),
      prompt: Type.String(),
      position: Type.Integer({ minimum: 0 }),
      kind: Type.Literal("single_choice"),
      options: Type.Array(
        Type.Object(
          {
            id: Type.String({ format: "uuid" }),
            label: Type.String(),
          },
          { additionalProperties: false },
        ),
      ),
    },
    { additionalProperties: false },
  ),
]);

export const JobApplyProjectionSchema = Type.Object(
  {
    jobId: Type.String({ format: "uuid" }),
    title: Type.String(),
    screeningQuestions: Type.Array(ApplyProjectionScreeningQuestionSchema),
  },
  { additionalProperties: false },
);

export type JobApplyProjection = Static<typeof JobApplyProjectionSchema>;

export const GetJobApplyProjectionQuerySchema = Type.Object(
  {
    type: Type.Literal("getJobApplyProjection"),
    sessionToken: Type.String({ minLength: 1 }),
    jobId: Type.String({ format: "uuid" }),
  },
  { additionalProperties: false },
);

export type GetJobApplyProjectionQuery = Static<
  typeof GetJobApplyProjectionQuerySchema
>;

export const ListJobTemplatesQuerySchema = Type.Object(
  {
    type: Type.Literal("listJobTemplates"),
    limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
    cursor: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

export type ListJobTemplatesQuery = Static<typeof ListJobTemplatesQuerySchema>;

export const GetJobTemplateQuerySchema = Type.Object(
  {
    type: Type.Literal("getJobTemplate"),
    templateId: Type.String({ format: "uuid" }),
  },
  { additionalProperties: false },
);

export type GetJobTemplateQuery = Static<typeof GetJobTemplateQuerySchema>;

export const ListCandidatesQuerySchema = Type.Object(
  {
    type: Type.Literal("listCandidates"),
    q: Type.Optional(Type.String({ minLength: 1 })),
    limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
    cursor: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

export type ListCandidatesQuery = Static<typeof ListCandidatesQuerySchema>;

export const GetCandidateQuerySchema = Type.Object(
  {
    type: Type.Literal("getCandidate"),
    candidateId: Type.String({ format: "uuid" }),
  },
  { additionalProperties: false },
);

export type GetCandidateQuery = Static<typeof GetCandidateQuerySchema>;

export const ListApplicationsQuerySchema = Type.Object(
  {
    type: Type.Literal("listApplications"),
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
    limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
    cursor: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

export type ListApplicationsQuery = Static<typeof ListApplicationsQuerySchema>;

export const GetApplicationQuerySchema = Type.Object(
  {
    type: Type.Literal("getApplication"),
    applicationId: Type.String({ format: "uuid" }),
  },
  { additionalProperties: false },
);

export type GetApplicationQuery = Static<typeof GetApplicationQuerySchema>;

export const ListMyApplicationsQuerySchema = Type.Object(
  {
    type: Type.Literal("listMyApplications"),
    sessionToken: Type.String({ minLength: 1 }),
    limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
    cursor: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

export type ListMyApplicationsQuery = Static<typeof ListMyApplicationsQuerySchema>;

export const GetMyApplicationQuerySchema = Type.Object(
  {
    type: Type.Literal("getMyApplication"),
    sessionToken: Type.String({ minLength: 1 }),
    applicationId: Type.String({ format: "uuid" }),
  },
  { additionalProperties: false },
);

export type GetMyApplicationQuery = Static<typeof GetMyApplicationQuerySchema>;

export const ListAuditEntriesQuerySchema = Type.Object(
  {
    type: Type.Literal("listAuditEntries"),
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
    limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
    cursor: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

export type ListAuditEntriesQuery = Static<typeof ListAuditEntriesQuerySchema>;

export const SuggestJobSourcesQuerySchema = Type.Object(
  {
    type: Type.Literal("suggestJobSources"),
    titleHint: Type.Optional(Type.String()),
    needle: Type.Optional(Type.String()),
  },
  { additionalProperties: false },
);

export type SuggestJobSourcesQuery = Static<typeof SuggestJobSourcesQuerySchema>;

export const SuggestEvaluationRubricQuerySchema = Type.Object(
  {
    type: Type.Literal("suggestEvaluationRubric"),
    jobId: Type.String({ format: "uuid" }),
  },
  { additionalProperties: false },
);

export type SuggestEvaluationRubricQuery = Static<
  typeof SuggestEvaluationRubricQuerySchema
>;

export type QueryRequest =
  | ListJobsQuery
  | GetJobQuery
  | GetJobApplyProjectionQuery
  | ListJobTemplatesQuery
  | GetJobTemplateQuery
  | ListCandidatesQuery
  | GetCandidateQuery
  | ListApplicationsQuery
  | GetApplicationQuery
  | ListMyApplicationsQuery
  | GetMyApplicationQuery
  | ListAuditEntriesQuery
  | SuggestJobSourcesQuery
  | SuggestEvaluationRubricQuery;
export const JobListItemSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    title: Type.String(),
    status: Type.Union([
      Type.Literal("draft"),
      Type.Literal("open"),
      Type.Literal("closed"),
    ]),
    department: Type.Union([Type.String(), Type.Null()]),
    applicationCount: Type.Integer({ minimum: 0 }),
    jobSections: JobRepresentationSchema.properties.jobSections,
  },
  { additionalProperties: false },
);

export type JobListItem = Static<typeof JobListItemSchema>;

export const JobListPageSchema = Type.Object(
  {
    data: Type.Array(JobListItemSchema),
    page: Type.Object(
      {
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
  },
  { additionalProperties: false },
);

export type JobListPage = Static<typeof JobListPageSchema>;

export const JobTemplateListItemSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    name: Type.String(),
    title: Type.Union([Type.String(), Type.Null()]),
    department: Type.Union([Type.String(), Type.Null()]),
    jobSections: JobTemplateRepresentationSchema.properties.jobSections,
  },
  { additionalProperties: false },
);

export type JobTemplateListItem = Static<typeof JobTemplateListItemSchema>;

export const JobTemplateListPageSchema = Type.Object(
  {
    data: Type.Array(JobTemplateListItemSchema),
    page: Type.Object(
      {
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
  },
  { additionalProperties: false },
);

export type JobTemplateListPage = Static<typeof JobTemplateListPageSchema>;

export const CandidateListItemSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    name: Type.String(),
    email: Type.String(),
    applicationCount: Type.Integer({ minimum: 0 }),
  },
  { additionalProperties: false },
);

export type CandidateListItem = Static<typeof CandidateListItemSchema>;

export const CandidateListPageSchema = Type.Object(
  {
    data: Type.Array(CandidateListItemSchema),
    page: Type.Object(
      {
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
  },
  { additionalProperties: false },
);

export type CandidateListPage = Static<typeof CandidateListPageSchema>;

export const ApplicationListItemSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    candidateId: Type.String({ format: "uuid" }),
    jobId: Type.String({ format: "uuid" }),
    status: Type.Union([
      Type.Literal("active"),
      Type.Literal("hired"),
      Type.Literal("rejected"),
      Type.Literal("withdrawn"),
    ]),
    currentStageId: Type.String({ format: "uuid" }),
    currentStageName: Type.String(),
    candidateName: Type.String(),
    candidateEmail: Type.String(),
    jobTitle: Type.String(),
  },
  { additionalProperties: false },
);

export type ApplicationListItem = Static<typeof ApplicationListItemSchema>;

export const ApplicationListPageSchema = Type.Object(
  {
    data: Type.Array(ApplicationListItemSchema),
    page: Type.Object(
      {
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
  },
  { additionalProperties: false },
);

export type ApplicationListPage = Static<typeof ApplicationListPageSchema>;

export const CandidateApplicationListItemSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    jobId: Type.String({ format: "uuid" }),
    jobTitle: Type.String(),
    status: Type.Union([
      Type.Literal("active"),
      Type.Literal("hired"),
      Type.Literal("rejected"),
      Type.Literal("withdrawn"),
    ]),
    statusLabel: Type.String({ minLength: 1 }),
    screeningKnockout: Type.Boolean(),
  },
  { additionalProperties: false },
);

export type CandidateApplicationListItem = Static<
  typeof CandidateApplicationListItemSchema
>;

export const CandidateApplicationListPageSchema = Type.Object(
  {
    data: Type.Array(CandidateApplicationListItemSchema),
    page: Type.Object(
      {
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
  },
  { additionalProperties: false },
);

export type CandidateApplicationListPage = Static<
  typeof CandidateApplicationListPageSchema
>;

export const AuditEntryRepresentationSchema = Type.Object(
  {
    operationId: Type.String({ format: "uuid" }),
    operationName: Type.String({ minLength: 1 }),
    operationVersion: Type.Integer({ minimum: 1 }),
    actorId: Type.String({ format: "uuid" }),
    delegatedRecruiterId: Type.Union([
      Type.String({ format: "uuid" }),
      Type.Null(),
    ]),
    correlationId: Type.String({ format: "uuid" }),
    causationId: Type.Union([Type.String({ format: "uuid" }), Type.Null()]),
    occurredAt: Type.String({ format: "date-time" }),
    result: Type.Union([
      Type.Literal("succeeded"),
      Type.Literal("rejected"),
    ]),
    rejectionCode: Type.Union([Type.String(), Type.Null()]),
    resources: Type.Array(
      Type.Object(
        {
          resourceType: Type.String({ minLength: 1 }),
          resourceId: Type.String({ format: "uuid" }),
        },
        { additionalProperties: false },
      ),
    ),
    payload: Type.Object(
      {
        schemaName: Type.String({ minLength: 1 }),
        schemaVersion: Type.Integer({ minimum: 1 }),
      },
      { additionalProperties: true },
    ),
  },
  { additionalProperties: false },
);

export type AuditEntryRepresentation = Static<
  typeof AuditEntryRepresentationSchema
>;

export const AuditListPageSchema = Type.Object(
  {
    data: Type.Array(AuditEntryRepresentationSchema),
    page: Type.Object(
      {
        nextCursor: Type.Union([Type.String(), Type.Null()]),
      },
      { additionalProperties: false },
    ),
  },
  { additionalProperties: false },
);

export type AuditListPage = Static<typeof AuditListPageSchema>;

export {
  ApplicationDetailRepresentationSchema,
  CandidateRepresentationSchema,
  JobRepresentationSchema,
  JobTemplateRepresentationSchema,
};