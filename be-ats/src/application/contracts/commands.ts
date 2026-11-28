import { Type, type Static } from "@sinclair/typebox";

export const CreateJobCommandSchema = Type.Object(
  {
    type: Type.Literal("createJob"),
    title: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export type CreateJobCommand = Static<typeof CreateJobCommandSchema>;

export const CreateJobTemplateCommandSchema = Type.Object(
  {
    type: Type.Literal("createJobTemplate"),
    name: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export type CreateJobTemplateCommand = Static<
  typeof CreateJobTemplateCommandSchema
>;

export const CreateJobFromTemplateCommandSchema = Type.Object(
  {
    type: Type.Literal("createJobFromTemplate"),
    templateId: Type.String({ format: "uuid" }),
    title: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export type CreateJobFromTemplateCommand = Static<
  typeof CreateJobFromTemplateCommandSchema
>;

export const CreateJobTemplateFromJobCommandSchema = Type.Object(
  {
    type: Type.Literal("createJobTemplateFromJob"),
    jobId: Type.String({ format: "uuid" }),
    name: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

export type CreateJobTemplateFromJobCommand = Static<
  typeof CreateJobTemplateFromJobCommandSchema
>;

export const DuplicateJobCommandSchema = Type.Object(
  {
    type: Type.Literal("duplicateJob"),
    jobId: Type.String({ format: "uuid" }),
    title: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export type DuplicateJobCommand = Static<typeof DuplicateJobCommandSchema>;

export const UpdateJobTemplateBasicsCommandSchema = Type.Object(
  {
    type: Type.Literal("updateJobTemplateBasics"),
    templateId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    title: Type.String({ minLength: 1 }),
    department: Type.String({ minLength: 1 }),
    employmentType: Type.Union([
      Type.Literal("full_time"),
      Type.Literal("part_time"),
      Type.Literal("contract"),
      Type.Literal("intern"),
    ]),
    seniority: Type.Union([
      Type.Literal("junior"),
      Type.Literal("mid"),
      Type.Literal("senior"),
      Type.Literal("staff"),
      Type.Literal("principal"),
    ]),
    headcount: Type.Integer({ minimum: 1 }),
  },
  { additionalProperties: false },
);

export type UpdateJobTemplateBasicsCommand = Static<
  typeof UpdateJobTemplateBasicsCommandSchema
>;

export const UpdateJobTemplateRoleDetailsCommandSchema = Type.Object(
  {
    type: Type.Literal("updateJobTemplateRoleDetails"),
    templateId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    description: Type.String({ minLength: 1 }),
    responsibilities: Type.String({ minLength: 1 }),
    requirements: Type.String({ minLength: 1 }),
    niceToHaves: Type.Optional(
      Type.Union([Type.String({ minLength: 1 }), Type.Null()]),
    ),
  },
  { additionalProperties: false },
);

export type UpdateJobTemplateRoleDetailsCommand = Static<
  typeof UpdateJobTemplateRoleDetailsCommandSchema
>;

export const UpdateJobTemplateLocationWorkModeCommandSchema = Type.Object(
  {
    type: Type.Literal("updateJobTemplateLocationWorkMode"),
    templateId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    workMode: Type.Union([
      Type.Literal("onsite"),
      Type.Literal("hybrid"),
      Type.Literal("remote"),
    ]),
    location: Type.Optional(Type.Union([Type.String({ minLength: 1 }), Type.Null()])),
    timezone: Type.Optional(Type.Union([Type.String({ minLength: 1 }), Type.Null()])),
  },
  { additionalProperties: false },
);

export type UpdateJobTemplateLocationWorkModeCommand = Static<
  typeof UpdateJobTemplateLocationWorkModeCommandSchema
>;

export const UpdateJobTemplateCompensationCommandSchema = Type.Object(
  {
    type: Type.Literal("updateJobTemplateCompensation"),
    templateId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    currency: Type.String({ pattern: "^[A-Za-z]{3}$" }),
    salaryMin: Type.Number(),
    salaryMax: Type.Number(),
    payPeriod: Type.Union([
      Type.Literal("hourly"),
      Type.Literal("monthly"),
      Type.Literal("yearly"),
    ]),
    benefitsSummary: Type.Optional(
      Type.Union([Type.String({ minLength: 1 }), Type.Null()]),
    ),
  },
  { additionalProperties: false },
);

export type UpdateJobTemplateCompensationCommand = Static<
  typeof UpdateJobTemplateCompensationCommandSchema
>;

export const UpdateJobTemplateRequisitionCommandSchema = Type.Object(
  {
    type: Type.Literal("updateJobTemplateRequisition"),
    templateId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    businessJustification: Type.String({ minLength: 1 }),
    targetHireDate: Type.String({ minLength: 1 }),
    costCenter: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export type UpdateJobTemplateRequisitionCommand = Static<
  typeof UpdateJobTemplateRequisitionCommandSchema
>;

export const UpdateJobTemplateHiringTeamCommandSchema = Type.Object(
  {
    type: Type.Literal("updateJobTemplateHiringTeam"),
    templateId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    hiringManagerName: Type.String({ minLength: 1 }),
    backupRecruiterNote: Type.Optional(
      Type.Union([Type.String({ minLength: 1 }), Type.Null()]),
    ),
  },
  { additionalProperties: false },
);

export type UpdateJobTemplateHiringTeamCommand = Static<
  typeof UpdateJobTemplateHiringTeamCommandSchema
>;

const ScreeningQuestionOptionInputSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    label: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

const ScreeningQuestionInputSchema = Type.Union([
  Type.Object(
    {
      prompt: Type.String({ minLength: 1 }),
      kind: Type.Optional(Type.Literal("free_text")),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      prompt: Type.String({ minLength: 1 }),
      kind: Type.Literal("single_choice"),
      options: Type.Array(ScreeningQuestionOptionInputSchema, { minItems: 2 }),
      eliminatory: Type.Optional(Type.Boolean()),
      passingOptionIds: Type.Optional(
        Type.Array(Type.String({ format: "uuid" })),
      ),
    },
    { additionalProperties: false },
  ),
]);

export const UpdateJobTemplateCandidateFormCommandSchema = Type.Object(
  {
    type: Type.Literal("updateJobTemplateCandidateForm"),
    templateId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    screeningQuestions: Type.Array(ScreeningQuestionInputSchema),
  },
  { additionalProperties: false },
);

export type UpdateJobTemplateCandidateFormCommand = Static<
  typeof UpdateJobTemplateCandidateFormCommandSchema
>;

const StageReplacementSchema = Type.Object(
  {
    id: Type.Optional(Type.String({ format: "uuid" })),
    name: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export const ReconfigureHiringProcessCommandSchema = Type.Object(
  {
    type: Type.Literal("reconfigureHiringProcess"),
    jobId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    stages: Type.Array(StageReplacementSchema, { minItems: 1 }),
  },
  { additionalProperties: false },
);

export type ReconfigureHiringProcessCommand = Static<
  typeof ReconfigureHiringProcessCommandSchema
>;

const CriterionReplacementSchema = Type.Object(
  {
    id: Type.Optional(Type.String({ format: "uuid" })),
    name: Type.String({ minLength: 1 }),
    description: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export const ReconfigureEvaluationRubricCommandSchema = Type.Object(
  {
    type: Type.Literal("reconfigureEvaluationRubric"),
    jobId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    stages: Type.Array(
      Type.Object(
        {
          stageId: Type.String({ format: "uuid" }),
          criteria: Type.Array(CriterionReplacementSchema),
        },
        { additionalProperties: false },
      ),
    ),
  },
  { additionalProperties: false },
);

export type ReconfigureEvaluationRubricCommand = Static<
  typeof ReconfigureEvaluationRubricCommandSchema
>;

export const ReconfigureJobTemplateHiringProcessCommandSchema = Type.Object(
  {
    type: Type.Literal("reconfigureJobTemplateHiringProcess"),
    templateId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    stages: Type.Array(StageReplacementSchema, { minItems: 1 }),
  },
  { additionalProperties: false },
);

export type ReconfigureJobTemplateHiringProcessCommand = Static<
  typeof ReconfigureJobTemplateHiringProcessCommandSchema
>;

export const ReconfigureJobTemplateEvaluationRubricCommandSchema = Type.Object(
  {
    type: Type.Literal("reconfigureJobTemplateEvaluationRubric"),
    templateId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    stages: Type.Array(
      Type.Object(
        {
          stageId: Type.String({ format: "uuid" }),
          criteria: Type.Array(CriterionReplacementSchema),
        },
        { additionalProperties: false },
      ),
    ),
  },
  { additionalProperties: false },
);

export type ReconfigureJobTemplateEvaluationRubricCommand = Static<
  typeof ReconfigureJobTemplateEvaluationRubricCommandSchema
>;

export const UpdateJobDetailsCommandSchema = Type.Object(
  {
    type: Type.Literal("updateJobDetails"),
    jobId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    title: Type.Optional(Type.String({ minLength: 1 })),
    description: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

export type UpdateJobDetailsCommand = Static<
  typeof UpdateJobDetailsCommandSchema
>;

export const UpdateJobBasicsCommandSchema = Type.Object(
  {
    type: Type.Literal("updateJobBasics"),
    jobId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    title: Type.String({ minLength: 1 }),
    department: Type.String({ minLength: 1 }),
    employmentType: Type.Union([
      Type.Literal("full_time"),
      Type.Literal("part_time"),
      Type.Literal("contract"),
      Type.Literal("intern"),
    ]),
    seniority: Type.Union([
      Type.Literal("junior"),
      Type.Literal("mid"),
      Type.Literal("senior"),
      Type.Literal("staff"),
      Type.Literal("principal"),
    ]),
    headcount: Type.Integer({ minimum: 1 }),
  },
  { additionalProperties: false },
);

export type UpdateJobBasicsCommand = Static<typeof UpdateJobBasicsCommandSchema>;

export const UpdateJobRoleDetailsCommandSchema = Type.Object(
  {
    type: Type.Literal("updateJobRoleDetails"),
    jobId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    description: Type.String({ minLength: 1 }),
    responsibilities: Type.String({ minLength: 1 }),
    requirements: Type.String({ minLength: 1 }),
    niceToHaves: Type.Optional(
      Type.Union([Type.String({ minLength: 1 }), Type.Null()]),
    ),
  },
  { additionalProperties: false },
);

export type UpdateJobRoleDetailsCommand = Static<
  typeof UpdateJobRoleDetailsCommandSchema
>;

export const UpdateJobLocationWorkModeCommandSchema = Type.Object(
  {
    type: Type.Literal("updateJobLocationWorkMode"),
    jobId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    workMode: Type.Union([
      Type.Literal("onsite"),
      Type.Literal("hybrid"),
      Type.Literal("remote"),
    ]),
    location: Type.Optional(Type.Union([Type.String({ minLength: 1 }), Type.Null()])),
    timezone: Type.Optional(Type.Union([Type.String({ minLength: 1 }), Type.Null()])),
  },
  { additionalProperties: false },
);

export type UpdateJobLocationWorkModeCommand = Static<
  typeof UpdateJobLocationWorkModeCommandSchema
>;

export const UpdateJobCompensationCommandSchema = Type.Object(
  {
    type: Type.Literal("updateJobCompensation"),
    jobId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    currency: Type.String({ pattern: "^[A-Za-z]{3}$" }),
    salaryMin: Type.Number(),
    salaryMax: Type.Number(),
    payPeriod: Type.Union([
      Type.Literal("hourly"),
      Type.Literal("monthly"),
      Type.Literal("yearly"),
    ]),
    benefitsSummary: Type.Optional(
      Type.Union([Type.String({ minLength: 1 }), Type.Null()]),
    ),
  },
  { additionalProperties: false },
);

export type UpdateJobCompensationCommand = Static<
  typeof UpdateJobCompensationCommandSchema
>;

export const UpdateJobRequisitionCommandSchema = Type.Object(
  {
    type: Type.Literal("updateJobRequisition"),
    jobId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    businessJustification: Type.String({ minLength: 1 }),
    targetHireDate: Type.String({ minLength: 1 }),
    costCenter: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export type UpdateJobRequisitionCommand = Static<
  typeof UpdateJobRequisitionCommandSchema
>;

export const UpdateJobHiringTeamCommandSchema = Type.Object(
  {
    type: Type.Literal("updateJobHiringTeam"),
    jobId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    hiringManagerName: Type.String({ minLength: 1 }),
    backupRecruiterNote: Type.Optional(
      Type.Union([Type.String({ minLength: 1 }), Type.Null()]),
    ),
  },
  { additionalProperties: false },
);

export type UpdateJobHiringTeamCommand = Static<
  typeof UpdateJobHiringTeamCommandSchema
>;

export const UpdateJobCandidateFormCommandSchema = Type.Object(
  {
    type: Type.Literal("updateJobCandidateForm"),
    jobId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    screeningQuestions: Type.Array(ScreeningQuestionInputSchema),
  },
  { additionalProperties: false },
);

export type UpdateJobCandidateFormCommand = Static<
  typeof UpdateJobCandidateFormCommandSchema
>;

export const OpenJobCommandSchema = Type.Object(
  {
    type: Type.Literal("openJob"),
    jobId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
  },
  { additionalProperties: false },
);

export type OpenJobCommand = Static<typeof OpenJobCommandSchema>;

export const CloseJobCommandSchema = Type.Object(
  {
    type: Type.Literal("closeJob"),
    jobId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
  },
  { additionalProperties: false },
);

export type CloseJobCommand = Static<typeof CloseJobCommandSchema>;

export const ReopenJobCommandSchema = Type.Object(
  {
    type: Type.Literal("reopenJob"),
    jobId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
  },
  { additionalProperties: false },
);

export type ReopenJobCommand = Static<typeof ReopenJobCommandSchema>;

export const CreateCandidateCommandSchema = Type.Object(
  {
    type: Type.Literal("createCandidate"),
    name: Type.String({ minLength: 1 }),
    email: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export type CreateCandidateCommand = Static<typeof CreateCandidateCommandSchema>;

export const UpdateCandidateCommandSchema = Type.Object(
  {
    type: Type.Literal("updateCandidate"),
    candidateId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    name: Type.Optional(Type.String({ minLength: 1 })),
    email: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

export type UpdateCandidateCommand = Static<typeof UpdateCandidateCommandSchema>;

const ScreeningAnswerInputSchema = Type.Union([
  Type.Object(
    {
      questionId: Type.String({ format: "uuid" }),
      text: Type.String({ minLength: 1 }),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      questionId: Type.String({ format: "uuid" }),
      optionId: Type.String({ format: "uuid" }),
    },
    { additionalProperties: false },
  ),
]);

export const CreateApplicationCommandSchema = Type.Object(
  {
    type: Type.Literal("createApplication"),
    candidateId: Type.String({ format: "uuid" }),
    jobId: Type.String({ format: "uuid" }),
    resumeSnapshot: Type.String({ minLength: 1 }),
    screeningAnswers: Type.Array(ScreeningAnswerInputSchema),
  },
  { additionalProperties: false },
);

export type CreateApplicationCommand = Static<
  typeof CreateApplicationCommandSchema
>;

export const CreateCandidateApplicationCommandSchema = Type.Object(
  {
    type: Type.Literal("createCandidateApplication"),
    sessionToken: Type.String({ minLength: 1 }),
    jobId: Type.String({ format: "uuid" }),
    resumeSnapshot: Type.String({ minLength: 1 }),
    screeningAnswers: Type.Array(ScreeningAnswerInputSchema),
  },
  { additionalProperties: false },
);

export type CreateCandidateApplicationCommand = Static<
  typeof CreateCandidateApplicationCommandSchema
>;

export const MoveApplicationCommandSchema = Type.Object(
  {
    type: Type.Literal("moveApplication"),
    applicationId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    stageId: Type.String({ format: "uuid" }),
    justification: Type.String({ minLength: 1 }),
    citedEvaluationIds: Type.Optional(
      Type.Array(Type.String({ format: "uuid" })),
    ),
  },
  { additionalProperties: false },
);

export type MoveApplicationCommand = Static<typeof MoveApplicationCommandSchema>;

const ApplicationStatusChangeFields = {
  applicationId: Type.String({ format: "uuid" }),
  expectedVersion: Type.Integer({ minimum: 1 }),
  justification: Type.String({ minLength: 1 }),
  citedEvaluationIds: Type.Optional(
    Type.Array(Type.String({ format: "uuid" })),
  ),
};

export const HireApplicationCommandSchema = Type.Object(
  {
    type: Type.Literal("hireApplication"),
    ...ApplicationStatusChangeFields,
  },
  { additionalProperties: false },
);

export type HireApplicationCommand = Static<typeof HireApplicationCommandSchema>;

export const RejectApplicationCommandSchema = Type.Object(
  {
    type: Type.Literal("rejectApplication"),
    ...ApplicationStatusChangeFields,
  },
  { additionalProperties: false },
);

export type RejectApplicationCommand = Static<
  typeof RejectApplicationCommandSchema
>;

export const WithdrawApplicationCommandSchema = Type.Object(
  {
    type: Type.Literal("withdrawApplication"),
    applicationId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    justification: Type.Optional(Type.String()),
    citedEvaluationIds: Type.Optional(
      Type.Array(Type.String({ format: "uuid" })),
    ),
  },
  { additionalProperties: false },
);

export type WithdrawApplicationCommand = Static<
  typeof WithdrawApplicationCommandSchema
>;

export const ReopenApplicationCommandSchema = Type.Object(
  {
    type: Type.Literal("reopenApplication"),
    ...ApplicationStatusChangeFields,
  },
  { additionalProperties: false },
);

export type ReopenApplicationCommand = Static<
  typeof ReopenApplicationCommandSchema
>;

export const SubmitEvaluationCommandSchema = Type.Object(
  {
    type: Type.Literal("submitEvaluation"),
    applicationId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    recommendation: Type.Union([
      Type.Literal("strong_no"),
      Type.Literal("no"),
      Type.Literal("yes"),
      Type.Literal("strong_yes"),
    ]),
    responses: Type.Array(
      Type.Object(
        {
          criterionId: Type.String({ format: "uuid" }),
          score: Type.Integer({ minimum: 1, maximum: 5 }),
          evidence: Type.String({ minLength: 1 }),
        },
        { additionalProperties: false },
      ),
      { minItems: 1 },
    ),
    supersedesEvaluationId: Type.Optional(Type.String({ format: "uuid" })),
  },
  { additionalProperties: false },
);

export type SubmitEvaluationCommand = Static<
  typeof SubmitEvaluationCommandSchema
>;

export const RecordInterviewCommandSchema = Type.Object(
  {
    type: Type.Literal("recordInterview"),
    applicationId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    stageId: Type.String({ format: "uuid" }),
    summary: Type.String({ minLength: 1 }),
    occurredAt: Type.String({ format: "date-time" }),
    participants: Type.Array(
      Type.Object(
        {
          name: Type.String({ minLength: 1 }),
          role: Type.Union([
            Type.Literal("candidate"),
            Type.Literal("interviewer"),
            Type.Literal("other"),
          ]),
          actorId: Type.Optional(Type.String({ format: "uuid" })),
        },
        { additionalProperties: false },
      ),
      { minItems: 1 },
    ),
  },
  { additionalProperties: false },
);

export type RecordInterviewCommand = Static<
  typeof RecordInterviewCommandSchema
>;

export const AddApplicationNoteCommandSchema = Type.Object(
  {
    type: Type.Literal("addApplicationNote"),
    applicationId: Type.String({ format: "uuid" }),
    expectedVersion: Type.Integer({ minimum: 1 }),
    stageId: Type.Optional(Type.String({ format: "uuid" })),
    text: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export type AddApplicationNoteCommand = Static<
  typeof AddApplicationNoteCommandSchema
>;

export const RequestCandidateAccessCommandSchema = Type.Object(
  {
    type: Type.Literal("requestCandidateAccess"),
    email: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export type RequestCandidateAccessCommand = Static<
  typeof RequestCandidateAccessCommandSchema
>;

export const VerifyCandidateAccessCommandSchema = Type.Object(
  {
    type: Type.Literal("verifyCandidateAccess"),
    email: Type.String({ minLength: 1 }),
    token: Type.String({ minLength: 1 }),
    name: Type.Optional(Type.String()),
  },
  { additionalProperties: false },
);

export type VerifyCandidateAccessCommand = Static<
  typeof VerifyCandidateAccessCommandSchema
>;

export const RevokeCandidateAccessSessionCommandSchema = Type.Object(
  {
    type: Type.Literal("revokeCandidateAccessSession"),
    sessionToken: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export type RevokeCandidateAccessSessionCommand = Static<
  typeof RevokeCandidateAccessSessionCommandSchema
>;

export type Command =
  | CreateJobCommand
  | CreateJobTemplateCommand
  | CreateJobFromTemplateCommand
  | CreateJobTemplateFromJobCommand
  | DuplicateJobCommand
  | UpdateJobTemplateBasicsCommand
  | UpdateJobTemplateRoleDetailsCommand
  | UpdateJobTemplateLocationWorkModeCommand
  | UpdateJobTemplateCompensationCommand
  | UpdateJobTemplateRequisitionCommand
  | UpdateJobTemplateHiringTeamCommand
  | UpdateJobTemplateCandidateFormCommand
  | ReconfigureJobTemplateHiringProcessCommand
  | ReconfigureJobTemplateEvaluationRubricCommand
  | ReconfigureHiringProcessCommand
  | ReconfigureEvaluationRubricCommand
  | UpdateJobDetailsCommand
  | UpdateJobBasicsCommand
  | UpdateJobRoleDetailsCommand
  | UpdateJobLocationWorkModeCommand
  | UpdateJobCompensationCommand
  | UpdateJobRequisitionCommand
  | UpdateJobHiringTeamCommand
  | UpdateJobCandidateFormCommand
  | OpenJobCommand
  | CloseJobCommand
  | ReopenJobCommand
  | CreateCandidateCommand
  | UpdateCandidateCommand
  | CreateApplicationCommand
  | CreateCandidateApplicationCommand
  | MoveApplicationCommand
  | HireApplicationCommand
  | RejectApplicationCommand
  | WithdrawApplicationCommand
  | ReopenApplicationCommand
  | SubmitEvaluationCommand
  | RecordInterviewCommand
  | AddApplicationNoteCommand
  | RequestCandidateAccessCommand
  | VerifyCandidateAccessCommand
  | RevokeCandidateAccessSessionCommand;

export const CandidateAccessChallengeRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    email: Type.String(),
    challengeExpiresAt: Type.String({ format: "date-time" }),
    version: Type.Integer({ minimum: 1 }),
    createdAt: Type.String({ format: "date-time" }),
    updatedAt: Type.String({ format: "date-time" }),
  },
  { additionalProperties: false },
);

export type CandidateAccessChallengeRepresentation = Static<
  typeof CandidateAccessChallengeRepresentationSchema
>;

export const CandidateAccessSessionRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    candidateId: Type.String({ format: "uuid" }),
    sessionToken: Type.String({ minLength: 1 }),
    expiresAt: Type.String({ format: "date-time" }),
    version: Type.Integer({ minimum: 1 }),
    createdAt: Type.String({ format: "date-time" }),
    updatedAt: Type.String({ format: "date-time" }),
  },
  { additionalProperties: false },
);

export type CandidateAccessSessionRepresentation = Static<
  typeof CandidateAccessSessionRepresentationSchema
>;

export const CandidateAccessSessionRevocationRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    candidateId: Type.String({ format: "uuid" }),
    revoked: Type.Literal(true),
    version: Type.Integer({ minimum: 1 }),
    createdAt: Type.String({ format: "date-time" }),
    updatedAt: Type.String({ format: "date-time" }),
  },
  { additionalProperties: false },
);

export type CandidateAccessSessionRevocationRepresentation = Static<
  typeof CandidateAccessSessionRevocationRepresentationSchema
>;

const JobSectionCompletenessSchema = Type.Object(
  {
    status: Type.Union([Type.Literal("complete"), Type.Literal("incomplete")]),
    missingFields: Type.Array(Type.String()),
  },
  { additionalProperties: false },
);

const ScreeningQuestionOptionRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    label: Type.String(),
  },
  { additionalProperties: false },
);

const ScreeningQuestionRepresentationSchema = Type.Union([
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
      options: Type.Array(ScreeningQuestionOptionRepresentationSchema),
      eliminatory: Type.Boolean(),
      passingOptionIds: Type.Array(Type.String({ format: "uuid" })),
    },
    { additionalProperties: false },
  ),
]);

export const JobRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    title: Type.String(),
    description: Type.Union([Type.String(), Type.Null()]),
    status: Type.Union([
      Type.Literal("draft"),
      Type.Literal("open"),
      Type.Literal("closed"),
    ]),
    version: Type.Integer({ minimum: 1 }),
    createdAt: Type.String({ format: "date-time" }),
    updatedAt: Type.String({ format: "date-time" }),
    sourcedFromTemplateId: Type.Union([
      Type.String({ format: "uuid" }),
      Type.Null(),
    ]),
    sourcedFromJobId: Type.Union([
      Type.String({ format: "uuid" }),
      Type.Null(),
    ]),
    department: Type.Union([Type.String(), Type.Null()]),
    employmentType: Type.Union([
      Type.Literal("full_time"),
      Type.Literal("part_time"),
      Type.Literal("contract"),
      Type.Literal("intern"),
      Type.Null(),
    ]),
    seniority: Type.Union([
      Type.Literal("junior"),
      Type.Literal("mid"),
      Type.Literal("senior"),
      Type.Literal("staff"),
      Type.Literal("principal"),
      Type.Null(),
    ]),
    headcount: Type.Union([Type.Integer({ minimum: 1 }), Type.Null()]),
    responsibilities: Type.Union([Type.String(), Type.Null()]),
    requirements: Type.Union([Type.String(), Type.Null()]),
    niceToHaves: Type.Union([Type.String(), Type.Null()]),
    workMode: Type.Union([
      Type.Literal("onsite"),
      Type.Literal("hybrid"),
      Type.Literal("remote"),
      Type.Null(),
    ]),
    location: Type.Union([Type.String(), Type.Null()]),
    timezone: Type.Union([Type.String(), Type.Null()]),
    currency: Type.Union([Type.String(), Type.Null()]),
    salaryMin: Type.Union([Type.Number(), Type.Null()]),
    salaryMax: Type.Union([Type.Number(), Type.Null()]),
    payPeriod: Type.Union([
      Type.Literal("hourly"),
      Type.Literal("monthly"),
      Type.Literal("yearly"),
      Type.Null(),
    ]),
    benefitsSummary: Type.Union([Type.String(), Type.Null()]),
    businessJustification: Type.Union([Type.String(), Type.Null()]),
    targetHireDate: Type.Union([Type.String(), Type.Null()]),
    costCenter: Type.Union([Type.String(), Type.Null()]),
    hiringManagerName: Type.Union([Type.String(), Type.Null()]),
    backupRecruiterNote: Type.Union([Type.String(), Type.Null()]),
    screeningQuestions: Type.Array(ScreeningQuestionRepresentationSchema),
    jobSections: Type.Object(
      {
        basics: JobSectionCompletenessSchema,
        role_details: JobSectionCompletenessSchema,
        location_work_mode: JobSectionCompletenessSchema,
        compensation: JobSectionCompletenessSchema,
        requisition: JobSectionCompletenessSchema,
        hiring_team: JobSectionCompletenessSchema,
        candidate_form: JobSectionCompletenessSchema,
        hiring_process: JobSectionCompletenessSchema,
        evaluation_rubric: JobSectionCompletenessSchema,
      },
      { additionalProperties: false },
    ),
    hiringProcess: Type.Object(
      {
        stages: Type.Array(
          Type.Object(
            {
              id: Type.String({ format: "uuid" }),
              name: Type.String(),
              position: Type.Integer({ minimum: 0 }),
            },
            { additionalProperties: false },
          ),
        ),
      },
      { additionalProperties: false },
    ),
    evaluationRubric: Type.Object(
      {
        stages: Type.Array(
          Type.Object(
            {
              stageId: Type.String({ format: "uuid" }),
              criteria: Type.Array(
                Type.Object(
                  {
                    id: Type.String({ format: "uuid" }),
                    name: Type.String(),
                    description: Type.String(),
                    position: Type.Integer({ minimum: 0 }),
                  },
                  { additionalProperties: false },
                ),
              ),
            },
            { additionalProperties: false },
          ),
        ),
      },
      { additionalProperties: false },
    ),
  },
  { additionalProperties: false },
);

export type JobRepresentation = Static<typeof JobRepresentationSchema>;

export const JobTemplateRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    name: Type.String(),
    version: Type.Integer({ minimum: 1 }),
    createdAt: Type.String({ format: "date-time" }),
    updatedAt: Type.String({ format: "date-time" }),
    title: Type.Union([Type.String(), Type.Null()]),
    description: Type.Union([Type.String(), Type.Null()]),
    department: Type.Union([Type.String(), Type.Null()]),
    employmentType: Type.Union([
      Type.Literal("full_time"),
      Type.Literal("part_time"),
      Type.Literal("contract"),
      Type.Literal("intern"),
      Type.Null(),
    ]),
    seniority: Type.Union([
      Type.Literal("junior"),
      Type.Literal("mid"),
      Type.Literal("senior"),
      Type.Literal("staff"),
      Type.Literal("principal"),
      Type.Null(),
    ]),
    headcount: Type.Union([Type.Integer({ minimum: 1 }), Type.Null()]),
    responsibilities: Type.Union([Type.String(), Type.Null()]),
    requirements: Type.Union([Type.String(), Type.Null()]),
    niceToHaves: Type.Union([Type.String(), Type.Null()]),
    workMode: Type.Union([
      Type.Literal("onsite"),
      Type.Literal("hybrid"),
      Type.Literal("remote"),
      Type.Null(),
    ]),
    location: Type.Union([Type.String(), Type.Null()]),
    timezone: Type.Union([Type.String(), Type.Null()]),
    currency: Type.Union([Type.String(), Type.Null()]),
    salaryMin: Type.Union([Type.Number(), Type.Null()]),
    salaryMax: Type.Union([Type.Number(), Type.Null()]),
    payPeriod: Type.Union([
      Type.Literal("hourly"),
      Type.Literal("monthly"),
      Type.Literal("yearly"),
      Type.Null(),
    ]),
    benefitsSummary: Type.Union([Type.String(), Type.Null()]),
    businessJustification: Type.Union([Type.String(), Type.Null()]),
    targetHireDate: Type.Union([Type.String(), Type.Null()]),
    costCenter: Type.Union([Type.String(), Type.Null()]),
    hiringManagerName: Type.Union([Type.String(), Type.Null()]),
    backupRecruiterNote: Type.Union([Type.String(), Type.Null()]),
    screeningQuestions: Type.Array(ScreeningQuestionRepresentationSchema),
    jobSections: Type.Object(
      {
        basics: JobSectionCompletenessSchema,
        role_details: JobSectionCompletenessSchema,
        location_work_mode: JobSectionCompletenessSchema,
        compensation: JobSectionCompletenessSchema,
        requisition: JobSectionCompletenessSchema,
        hiring_team: JobSectionCompletenessSchema,
        candidate_form: JobSectionCompletenessSchema,
        hiring_process: JobSectionCompletenessSchema,
        evaluation_rubric: JobSectionCompletenessSchema,
      },
      { additionalProperties: false },
    ),
    hiringProcess: Type.Object(
      {
        stages: Type.Array(
          Type.Object(
            {
              id: Type.String({ format: "uuid" }),
              name: Type.String(),
              position: Type.Integer({ minimum: 0 }),
            },
            { additionalProperties: false },
          ),
        ),
      },
      { additionalProperties: false },
    ),
    evaluationRubric: Type.Object(
      {
        stages: Type.Array(
          Type.Object(
            {
              stageId: Type.String({ format: "uuid" }),
              criteria: Type.Array(
                Type.Object(
                  {
                    id: Type.String({ format: "uuid" }),
                    name: Type.String(),
                    description: Type.String(),
                    position: Type.Integer({ minimum: 0 }),
                  },
                  { additionalProperties: false },
                ),
              ),
            },
            { additionalProperties: false },
          ),
        ),
      },
      { additionalProperties: false },
    ),
  },
  { additionalProperties: false },
);

export type JobTemplateRepresentation = Static<
  typeof JobTemplateRepresentationSchema
>;

export const CandidateRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    name: Type.String(),
    email: Type.String(),
    version: Type.Integer({ minimum: 1 }),
    createdAt: Type.String({ format: "date-time" }),
    updatedAt: Type.String({ format: "date-time" }),
  },
  { additionalProperties: false },
);

export type CandidateRepresentation = Static<
  typeof CandidateRepresentationSchema
>;

const ScreeningAnswerRepresentationSchema = Type.Union([
  Type.Object(
    {
      questionId: Type.String({ format: "uuid" }),
      prompt: Type.String({ minLength: 1 }),
      text: Type.String(),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      questionId: Type.String({ format: "uuid" }),
      prompt: Type.String({ minLength: 1 }),
      optionId: Type.String({ format: "uuid" }),
      optionLabel: Type.String({ minLength: 1 }),
    },
    { additionalProperties: false },
  ),
]);

export { ScreeningAnswerRepresentationSchema };

export const ApplicationRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    candidateId: Type.String({ format: "uuid" }),
    jobId: Type.String({ format: "uuid" }),
    resumeSnapshot: Type.String(),
    status: Type.Union([
      Type.Literal("active"),
      Type.Literal("hired"),
      Type.Literal("rejected"),
      Type.Literal("withdrawn"),
    ]),
    currentStageId: Type.String({ format: "uuid" }),
    screeningAnswers: Type.Array(ScreeningAnswerRepresentationSchema),
    version: Type.Integer({ minimum: 1 }),
    createdAt: Type.String({ format: "date-time" }),
    updatedAt: Type.String({ format: "date-time" }),
  },
  { additionalProperties: false },
);

export type ApplicationRepresentation = Static<
  typeof ApplicationRepresentationSchema
>;

export const CandidateApplicationRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    candidateId: Type.String({ format: "uuid" }),
    jobId: Type.String({ format: "uuid" }),
    jobTitle: Type.String(),
    resumeSnapshot: Type.String(),
    status: Type.Union([
      Type.Literal("active"),
      Type.Literal("hired"),
      Type.Literal("rejected"),
      Type.Literal("withdrawn"),
    ]),
    statusLabel: Type.String({ minLength: 1 }),
    screeningAnswers: Type.Array(ScreeningAnswerRepresentationSchema),
    screeningKnockout: Type.Boolean(),
    version: Type.Integer({ minimum: 1 }),
    createdAt: Type.String({ format: "date-time" }),
    updatedAt: Type.String({ format: "date-time" }),
  },
  { additionalProperties: false },
);

export type CandidateApplicationRepresentation = Static<
  typeof CandidateApplicationRepresentationSchema
>;

export const StageTransitionRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    applicationId: Type.String({ format: "uuid" }),
    fromStageId: Type.String({ format: "uuid" }),
    toStageId: Type.String({ format: "uuid" }),
    actorId: Type.String({ format: "uuid" }),
    occurredAt: Type.String({ format: "date-time" }),
  },
  { additionalProperties: false },
);

export type StageTransitionRepresentation = Static<
  typeof StageTransitionRepresentationSchema
>;

export const ApplicationDecisionRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    applicationId: Type.String({ format: "uuid" }),
    kind: Type.Union([
      Type.Literal("stage_move"),
      Type.Literal("hire"),
      Type.Literal("reject"),
      Type.Literal("withdraw"),
      Type.Literal("reopen"),
      Type.Literal("screening_knockout"),
    ]),
    justification: Type.String(),
    actorId: Type.String({ format: "uuid" }),
    occurredAt: Type.String({ format: "date-time" }),
    citedEvaluationIds: Type.Array(Type.String({ format: "uuid" })),
    stageTransitionId: Type.Union([
      Type.String({ format: "uuid" }),
      Type.Null(),
    ]),
  },
  { additionalProperties: false },
);

export type ApplicationDecisionRepresentation = Static<
  typeof ApplicationDecisionRepresentationSchema
>;

export const MoveApplicationRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    version: Type.Integer({ minimum: 1 }),
    createdAt: Type.String({ format: "date-time" }),
    updatedAt: Type.String({ format: "date-time" }),
    application: ApplicationRepresentationSchema,
    stageTransition: StageTransitionRepresentationSchema,
    decision: ApplicationDecisionRepresentationSchema,
  },
  { additionalProperties: false },
);

export type MoveApplicationRepresentation = Static<
  typeof MoveApplicationRepresentationSchema
>;

export const ApplicationStatusChangeRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    version: Type.Integer({ minimum: 1 }),
    createdAt: Type.String({ format: "date-time" }),
    updatedAt: Type.String({ format: "date-time" }),
    application: ApplicationRepresentationSchema,
    decision: ApplicationDecisionRepresentationSchema,
  },
  { additionalProperties: false },
);

export type ApplicationStatusChangeRepresentation = Static<
  typeof ApplicationStatusChangeRepresentationSchema
>;

export const EvaluationResponseRepresentationSchema = Type.Object(
  {
    criterionId: Type.String({ format: "uuid" }),
    score: Type.Integer({ minimum: 1, maximum: 5 }),
    evidence: Type.String(),
  },
  { additionalProperties: false },
);

export type EvaluationResponseRepresentation = Static<
  typeof EvaluationResponseRepresentationSchema
>;

export const EvaluationRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    version: Type.Integer({ minimum: 1 }),
    createdAt: Type.String({ format: "date-time" }),
    updatedAt: Type.String({ format: "date-time" }),
    applicationId: Type.String({ format: "uuid" }),
    stageId: Type.String({ format: "uuid" }),
    actorId: Type.String({ format: "uuid" }),
    recommendation: Type.Union([
      Type.Literal("strong_no"),
      Type.Literal("no"),
      Type.Literal("yes"),
      Type.Literal("strong_yes"),
    ]),
    responses: Type.Array(EvaluationResponseRepresentationSchema),
    supersedesEvaluationId: Type.Union([
      Type.String({ format: "uuid" }),
      Type.Null(),
    ]),
    recordedAt: Type.String({ format: "date-time" }),
    application: ApplicationRepresentationSchema,
  },
  { additionalProperties: false },
);

export type EvaluationRepresentation = Static<
  typeof EvaluationRepresentationSchema
>;

export const InterviewParticipantRepresentationSchema = Type.Object(
  {
    name: Type.String(),
    role: Type.Union([
      Type.Literal("candidate"),
      Type.Literal("interviewer"),
      Type.Literal("other"),
    ]),
    actorId: Type.Union([Type.String({ format: "uuid" }), Type.Null()]),
  },
  { additionalProperties: false },
);

export type InterviewParticipantRepresentation = Static<
  typeof InterviewParticipantRepresentationSchema
>;

export const InterviewRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    version: Type.Integer({ minimum: 1 }),
    createdAt: Type.String({ format: "date-time" }),
    updatedAt: Type.String({ format: "date-time" }),
    applicationId: Type.String({ format: "uuid" }),
    stageId: Type.String({ format: "uuid" }),
    actorId: Type.String({ format: "uuid" }),
    summary: Type.String(),
    occurredAt: Type.String({ format: "date-time" }),
    recordedAt: Type.String({ format: "date-time" }),
    participants: Type.Array(InterviewParticipantRepresentationSchema, {
      minItems: 1,
    }),
    application: ApplicationRepresentationSchema,
  },
  { additionalProperties: false },
);

export type InterviewRepresentation = Static<
  typeof InterviewRepresentationSchema
>;

export const ApplicationNoteRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    version: Type.Integer({ minimum: 1 }),
    createdAt: Type.String({ format: "date-time" }),
    updatedAt: Type.String({ format: "date-time" }),
    applicationId: Type.String({ format: "uuid" }),
    stageId: Type.Union([Type.String({ format: "uuid" }), Type.Null()]),
    actorId: Type.String({ format: "uuid" }),
    text: Type.String(),
    recordedAt: Type.String({ format: "date-time" }),
    application: ApplicationRepresentationSchema,
  },
  { additionalProperties: false },
);

export type ApplicationNoteRepresentation = Static<
  typeof ApplicationNoteRepresentationSchema
>;

export const EvaluationHistoryItemSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    applicationId: Type.String({ format: "uuid" }),
    stageId: Type.String({ format: "uuid" }),
    actorId: Type.String({ format: "uuid" }),
    recommendation: Type.Union([
      Type.Literal("strong_no"),
      Type.Literal("no"),
      Type.Literal("yes"),
      Type.Literal("strong_yes"),
    ]),
    responses: Type.Array(EvaluationResponseRepresentationSchema),
    supersedesEvaluationId: Type.Union([
      Type.String({ format: "uuid" }),
      Type.Null(),
    ]),
    recordedAt: Type.String({ format: "date-time" }),
  },
  { additionalProperties: false },
);

export type EvaluationHistoryItem = Static<typeof EvaluationHistoryItemSchema>;

export const InterviewHistoryItemSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    applicationId: Type.String({ format: "uuid" }),
    stageId: Type.String({ format: "uuid" }),
    actorId: Type.String({ format: "uuid" }),
    summary: Type.String(),
    occurredAt: Type.String({ format: "date-time" }),
    recordedAt: Type.String({ format: "date-time" }),
    participants: Type.Array(InterviewParticipantRepresentationSchema, {
      minItems: 1,
    }),
  },
  { additionalProperties: false },
);

export type InterviewHistoryItem = Static<typeof InterviewHistoryItemSchema>;

export const ApplicationNoteHistoryItemSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    applicationId: Type.String({ format: "uuid" }),
    stageId: Type.Union([Type.String({ format: "uuid" }), Type.Null()]),
    actorId: Type.String({ format: "uuid" }),
    text: Type.String(),
    recordedAt: Type.String({ format: "date-time" }),
  },
  { additionalProperties: false },
);

export type ApplicationNoteHistoryItem = Static<
  typeof ApplicationNoteHistoryItemSchema
>;

export const ApplicationDetailRepresentationSchema = Type.Object(
  {
    id: Type.String({ format: "uuid" }),
    candidateId: Type.String({ format: "uuid" }),
    jobId: Type.String({ format: "uuid" }),
    resumeSnapshot: Type.String(),
    status: Type.Union([
      Type.Literal("active"),
      Type.Literal("hired"),
      Type.Literal("rejected"),
      Type.Literal("withdrawn"),
    ]),
    currentStageId: Type.String({ format: "uuid" }),
    screeningAnswers: Type.Array(ScreeningAnswerRepresentationSchema),
    version: Type.Integer({ minimum: 1 }),
    createdAt: Type.String({ format: "date-time" }),
    updatedAt: Type.String({ format: "date-time" }),
    candidate: CandidateRepresentationSchema,
    job: JobRepresentationSchema,
    stageTransitions: Type.Array(StageTransitionRepresentationSchema),
    decisions: Type.Array(ApplicationDecisionRepresentationSchema),
    evaluations: Type.Array(EvaluationHistoryItemSchema),
    interviews: Type.Array(InterviewHistoryItemSchema),
    notes: Type.Array(ApplicationNoteHistoryItemSchema),
  },
  { additionalProperties: false },
);

export type ApplicationDetailRepresentation = Static<
  typeof ApplicationDetailRepresentationSchema
>;
