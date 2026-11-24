import {
  evaluateJobSectionCompleteness,
  type Job,
} from "../../domain/jobs/job.js";
import {
  evaluateJobTemplateSectionCompleteness,
  type JobTemplate,
} from "../../domain/job-templates/job-template.js";
import { toScreeningQuestionRepresentation } from "../../application/jobs/screening-question-representation.js";

const EXAMPLE_JOB_ID = "11111111-1111-4111-8111-111111111111";
const EXAMPLE_TEMPLATE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const EXAMPLE_CANDIDATE_ID = "22222222-2222-4222-8222-222222222222";
const EXAMPLE_APPLICATION_ID = "99999999-9999-4999-8999-999999999999";
const EXAMPLE_APPLICATION_KNOCKOUT_ID =
  "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const EXAMPLE_FREE_TEXT_QUESTION_ID = "55555555-5555-4555-8555-555555555555";
const EXAMPLE_CHOICE_QUESTION_ID = "88888888-8888-4888-8888-888888888888";
const EXAMPLE_OPTION_YES_ID = "66666666-6666-4666-8666-666666666666";
const EXAMPLE_OPTION_NO_ID = "77777777-7777-4777-8777-777777777777";
const EXAMPLE_ACCESS_CHALLENGE_ID = "33333333-3333-4333-8333-333333333333";
const EXAMPLE_ACCESS_SESSION_ID = "44444444-4444-4444-8444-444444444444";
const EXAMPLE_PORTAL_CANDIDATE_ID = "00000000-0000-4000-8000-000000000099";
const EXAMPLE_PORTAL_APPLICATION_ID = "00000000-0000-4000-8000-000000000091";
const EXAMPLE_PORTAL_APPLICATION_KNOCKOUT_ID =
  "00000000-0000-4000-8000-000000000092";
const EXAMPLE_PORTAL_EMAIL = "grace.hopper@example.invalid";
const EXAMPLE_ACCESS_TOKEN = "482913";
const EXAMPLE_SESSION_TOKEN = "session-27f0b7f0f3f34b6d9c9e0a4f6d8e7a1b";
const EXAMPLE_CREATED_AT = "2026-01-15T12:00:00.000Z";
const EXAMPLE_STAGES = [
  {
    id: "22222222-2222-4222-8222-222222222222",
    name: "Screening",
    normalizedName: "screening",
    position: 0,
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    name: "Interview",
    normalizedName: "interview",
    position: 1,
  },
  {
    id: "44444444-4444-4444-8444-444444444444",
    name: "Offer",
    normalizedName: "offer",
    position: 2,
  },
] as const;

const EXAMPLE_TEMPLATE_STAGES = [
  {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    name: "Screening",
    normalizedName: "screening",
    position: 0,
  },
  {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    name: "Interview",
    normalizedName: "interview",
    position: 1,
  },
  {
    id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    name: "Offer",
    normalizedName: "offer",
    position: 2,
  },
] as const;

const EMPTY_SECTION_FIELDS = {
  description: null,
  department: null,
  employmentType: null,
  seniority: null,
  headcount: null,
  responsibilities: null,
  requirements: null,
  niceToHaves: null,
  workMode: null,
  location: null,
  timezone: null,
  currency: null,
  salaryMin: null,
  salaryMax: null,
  payPeriod: null,
  benefitsSummary: null,
  businessJustification: null,
  targetHireDate: null,
  costCenter: null,
  hiringManagerName: null,
  backupRecruiterNote: null,
  screeningQuestions: [] as Job["screeningQuestions"],
} as const;

function toJobRepresentation(job: Job) {
  return {
    id: job.id,
    title: job.title,
    description: job.description,
    status: job.status,
    version: job.version,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
    sourcedFromTemplateId: job.sourcedFromTemplateId,
    sourcedFromJobId: job.sourcedFromJobId,
    department: job.department,
    employmentType: job.employmentType,
    seniority: job.seniority,
    headcount: job.headcount,
    responsibilities: job.responsibilities,
    requirements: job.requirements,
    niceToHaves: job.niceToHaves,
    workMode: job.workMode,
    location: job.location,
    timezone: job.timezone,
    currency: job.currency,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    payPeriod: job.payPeriod,
    benefitsSummary: job.benefitsSummary,
    businessJustification: job.businessJustification,
    targetHireDate: job.targetHireDate,
    costCenter: job.costCenter,
    hiringManagerName: job.hiringManagerName,
    backupRecruiterNote: job.backupRecruiterNote,
    screeningQuestions: job.screeningQuestions.map(
      toScreeningQuestionRepresentation,
    ),
    jobSections: evaluateJobSectionCompleteness(job),
    hiringProcess: {
      stages: job.stages.map((stage) => ({
        id: stage.id,
        name: stage.name,
        position: stage.position,
      })),
    },
    evaluationRubric: { stages: [] as const },
  };
}

function toJobTemplateRepresentation(template: JobTemplate) {
  const criteriaByStage = new Map<
    string,
    Array<{
      id: string;
      name: string;
      description: string;
      position: number;
    }>
  >();

  for (const criterion of template.criteria) {
    const bucket = criteriaByStage.get(criterion.stageId) ?? [];
    bucket.push({
      id: criterion.id,
      name: criterion.name,
      description: criterion.description,
      position: criterion.position,
    });
    criteriaByStage.set(criterion.stageId, bucket);
  }

  for (const bucket of criteriaByStage.values()) {
    bucket.sort((left, right) => left.position - right.position);
  }

  return {
    id: template.id,
    name: template.name,
    version: template.version,
    createdAt: template.createdAt.toISOString(),
    updatedAt: template.updatedAt.toISOString(),
    title: template.title,
    description: template.description,
    department: template.department,
    employmentType: template.employmentType,
    seniority: template.seniority,
    headcount: template.headcount,
    responsibilities: template.responsibilities,
    requirements: template.requirements,
    niceToHaves: template.niceToHaves,
    workMode: template.workMode,
    location: template.location,
    timezone: template.timezone,
    currency: template.currency,
    salaryMin: template.salaryMin,
    salaryMax: template.salaryMax,
    payPeriod: template.payPeriod,
    benefitsSummary: template.benefitsSummary,
    businessJustification: template.businessJustification,
    targetHireDate: template.targetHireDate,
    costCenter: template.costCenter,
    hiringManagerName: template.hiringManagerName,
    backupRecruiterNote: template.backupRecruiterNote,
    screeningQuestions: [...template.screeningQuestions]
      .sort((left, right) => left.position - right.position)
      .map(toScreeningQuestionRepresentation),
    jobSections: evaluateJobTemplateSectionCompleteness(template),
    hiringProcess: {
      stages: [...template.stages]
        .sort((left, right) => left.position - right.position)
        .map((stage) => ({
          id: stage.id,
          name: stage.name,
          position: stage.position,
        })),
    },
    evaluationRubric: {
      stages: [...template.stages]
        .sort((left, right) => left.position - right.position)
        .flatMap((stage) => {
          const criteria = criteriaByStage.get(stage.id);
          if (criteria === undefined || criteria.length === 0) {
            return [];
          }
          return [{ stageId: stage.id, criteria }];
        }),
    },
  };
}

function exampleJob(overrides: Partial<Job> & Pick<Job, "version">): Job {
  const updatedAt = new Date(EXAMPLE_CREATED_AT);
  updatedAt.setUTCMinutes(updatedAt.getUTCMinutes() + overrides.version - 1);
  return {
    id: EXAMPLE_JOB_ID,
    title: "Staff Engineer",
    status: "draft",
    createdAt: new Date(EXAMPLE_CREATED_AT),
    updatedAt,
    configurationFrozenAt: null,
    sourcedFromTemplateId: null,
    sourcedFromJobId: null,
    stages: EXAMPLE_STAGES.map((stage) => ({ ...stage })),
    criteria: [],
    ...EMPTY_SECTION_FIELDS,
    ...overrides,
  };
}

function exampleJobTemplate(
  overrides: Partial<JobTemplate> & Pick<JobTemplate, "version">,
): JobTemplate {
  const updatedAt = new Date(EXAMPLE_CREATED_AT);
  updatedAt.setUTCMinutes(updatedAt.getUTCMinutes() + overrides.version - 1);
  return {
    id: EXAMPLE_TEMPLATE_ID,
    name: "Staff Engineer Blueprint",
    createdAt: new Date(EXAMPLE_CREATED_AT),
    updatedAt,
    stages: [],
    criteria: [],
    title: null,
    ...EMPTY_SECTION_FIELDS,
    ...overrides,
  };
}

const updateJobBasicsRequest = {
  title: "Staff Engineer",
  department: "Engineering",
  employmentType: "full_time" as const,
  seniority: "staff" as const,
  headcount: 1,
};

const updateJobRoleDetailsRequest = {
  description: "Own backend platform services for hiring workflows.",
  responsibilities: "Design APIs, lead delivery, mentor engineers.",
  requirements: "TypeScript, distributed systems, production ownership.",
  niceToHaves: "ATS or HR-tech experience.",
};

const updateJobLocationWorkModeRequest = {
  workMode: "remote" as const,
  timezone: "America/Sao_Paulo",
};

const updateJobCompensationRequest = {
  currency: "BRL",
  salaryMin: 18000,
  salaryMax: 24000,
  payPeriod: "monthly" as const,
  benefitsSummary: "Health plan and meal allowance.",
};

const updateJobRequisitionRequest = {
  businessJustification: "Backfill for platform capacity.",
  targetHireDate: "2099-01-01",
  costCenter: "ENG-100",
};

const updateJobHiringTeamRequest = {
  hiringManagerName: "Ada Recruiter",
  backupRecruiterNote: "Ben covers interviews when Ada is out.",
};

const candidateFormPrompt =
  "Are you eligible to work remotely from Brazil?";
const candidateFormChoicePrompt =
  "Are you authorized to work in this country?";

const exampleScreeningQuestions = [
  {
    id: EXAMPLE_FREE_TEXT_QUESTION_ID,
    prompt: candidateFormPrompt,
    position: 0,
    kind: "free_text" as const,
  },
  {
    id: EXAMPLE_CHOICE_QUESTION_ID,
    prompt: candidateFormChoicePrompt,
    position: 1,
    kind: "single_choice" as const,
    options: [
      { id: EXAMPLE_OPTION_YES_ID, label: "Yes" },
      { id: EXAMPLE_OPTION_NO_ID, label: "No" },
    ],
    eliminatory: true,
    passingOptionIds: [EXAMPLE_OPTION_YES_ID],
  },
] as const;

const updateJobCandidateFormRequest = {
  screeningQuestions: [
    {
      prompt: candidateFormPrompt,
      kind: "free_text" as const,
    },
    {
      prompt: candidateFormChoicePrompt,
      kind: "single_choice" as const,
      options: [
        { id: EXAMPLE_OPTION_YES_ID, label: "Yes" },
        { id: EXAMPLE_OPTION_NO_ID, label: "No" },
      ],
      eliminatory: true,
      passingOptionIds: [EXAMPLE_OPTION_YES_ID],
    },
  ],
};

const createApplicationActiveAnswers = [
  {
    questionId: EXAMPLE_FREE_TEXT_QUESTION_ID,
    text: "Yes, I can work remotely from Brazil.",
  },
  {
    questionId: EXAMPLE_CHOICE_QUESTION_ID,
    optionId: EXAMPLE_OPTION_YES_ID,
  },
] as const;

const createApplicationKnockoutAnswers = [
  {
    questionId: EXAMPLE_FREE_TEXT_QUESTION_ID,
    text: "Yes, I can work remotely from Brazil.",
  },
  {
    questionId: EXAMPLE_CHOICE_QUESTION_ID,
    optionId: EXAMPLE_OPTION_NO_ID,
  },
] as const;

const createApplicationActiveAnswerSnapshots = [
  {
    questionId: EXAMPLE_FREE_TEXT_QUESTION_ID,
    prompt: candidateFormPrompt,
    text: "Yes, I can work remotely from Brazil.",
  },
  {
    questionId: EXAMPLE_CHOICE_QUESTION_ID,
    prompt: candidateFormChoicePrompt,
    optionId: EXAMPLE_OPTION_YES_ID,
    optionLabel: "Yes",
  },
] as const;

const createApplicationKnockoutAnswerSnapshots = [
  {
    questionId: EXAMPLE_FREE_TEXT_QUESTION_ID,
    prompt: candidateFormPrompt,
    text: "Yes, I can work remotely from Brazil.",
  },
  {
    questionId: EXAMPLE_CHOICE_QUESTION_ID,
    prompt: candidateFormChoicePrompt,
    optionId: EXAMPLE_OPTION_NO_ID,
    optionLabel: "No",
  },
] as const;

const applyProjectionScreeningQuestions = exampleScreeningQuestions.map(
  (question) =>
    question.kind === "single_choice"
      ? {
          id: question.id,
          prompt: question.prompt,
          position: question.position,
          kind: question.kind,
          options: question.options.map((option) => ({ ...option })),
        }
      : {
          id: question.id,
          prompt: question.prompt,
          position: question.position,
          kind: question.kind,
        },
);

const requestCandidateAccessRequest = {
  email: EXAMPLE_PORTAL_EMAIL,
};

const requestCandidateAccessResponse = {
  id: EXAMPLE_ACCESS_CHALLENGE_ID,
  email: EXAMPLE_PORTAL_EMAIL,
  challengeExpiresAt: "2026-01-15T12:15:00.000Z",
  version: 1,
  createdAt: EXAMPLE_CREATED_AT,
  updatedAt: EXAMPLE_CREATED_AT,
};

const verifyCandidateAccessRequest = {
  email: EXAMPLE_PORTAL_EMAIL,
  token: EXAMPLE_ACCESS_TOKEN,
  name: "Grace Hopper",
};

const verifyCandidateAccessResponse = {
  id: EXAMPLE_ACCESS_SESSION_ID,
  candidateId: EXAMPLE_PORTAL_CANDIDATE_ID,
  sessionToken: EXAMPLE_SESSION_TOKEN,
  expiresAt: "2026-01-16T12:00:00.000Z",
  version: 1,
  createdAt: EXAMPLE_CREATED_AT,
  updatedAt: EXAMPLE_CREATED_AT,
};

const revokeCandidateAccessSessionResponse = {
  id: EXAMPLE_ACCESS_SESSION_ID,
  candidateId: EXAMPLE_PORTAL_CANDIDATE_ID,
  revoked: true as const,
  version: 1,
  createdAt: EXAMPLE_CREATED_AT,
  updatedAt: EXAMPLE_CREATED_AT,
};

const lastAccessChallengeResponse = {
  email: EXAMPLE_PORTAL_EMAIL,
  token: EXAMPLE_ACCESS_TOKEN,
  expiresAt: "2026-01-15T12:15:00.000Z",
};

const jobApplyProjectionResponse = {
  jobId: EXAMPLE_JOB_ID,
  title: "Staff Engineer",
  screeningQuestions: applyProjectionScreeningQuestions,
};

const createCandidateApplicationRequest = {
  jobId: EXAMPLE_JOB_ID,
  resumeSnapshot: "Experienced engineer with distributed systems focus.",
  screeningAnswers: createApplicationActiveAnswers.map((answer) => ({
    ...answer,
  })),
};

const createCandidateApplicationResponse = {
  id: EXAMPLE_PORTAL_APPLICATION_ID,
  candidateId: EXAMPLE_PORTAL_CANDIDATE_ID,
  jobId: EXAMPLE_JOB_ID,
  jobTitle: "Staff Engineer",
  resumeSnapshot: "Experienced engineer with distributed systems focus.",
  status: "active" as const,
  statusLabel: "Active",
  screeningAnswers: createApplicationActiveAnswerSnapshots.map((answer) => ({
    ...answer,
  })),
  screeningKnockout: false,
  version: 1,
  createdAt: EXAMPLE_CREATED_AT,
  updatedAt: EXAMPLE_CREATED_AT,
};

const createCandidateApplicationKnockoutRequest = {
  jobId: EXAMPLE_JOB_ID,
  resumeSnapshot: "Experienced engineer with distributed systems focus.",
  screeningAnswers: createApplicationKnockoutAnswers.map((answer) => ({
    ...answer,
  })),
};

const createCandidateApplicationKnockoutResponse = {
  id: EXAMPLE_PORTAL_APPLICATION_KNOCKOUT_ID,
  candidateId: EXAMPLE_PORTAL_CANDIDATE_ID,
  jobId: EXAMPLE_JOB_ID,
  jobTitle: "Staff Engineer",
  resumeSnapshot: "Experienced engineer with distributed systems focus.",
  status: "rejected" as const,
  statusLabel: "Screening knockout",
  screeningAnswers: createApplicationKnockoutAnswerSnapshots.map((answer) => ({
    ...answer,
  })),
  screeningKnockout: true,
  version: 1,
  createdAt: EXAMPLE_CREATED_AT,
  updatedAt: EXAMPLE_CREATED_AT,
};

const listMyApplicationsResponse = {
  data: [
    {
      id: EXAMPLE_PORTAL_APPLICATION_ID,
      jobId: EXAMPLE_JOB_ID,
      jobTitle: "Staff Engineer",
      status: "active" as const,
      statusLabel: "Active",
      screeningKnockout: false,
    },
    {
      id: EXAMPLE_PORTAL_APPLICATION_KNOCKOUT_ID,
      jobId: EXAMPLE_JOB_ID,
      jobTitle: "Staff Engineer",
      status: "rejected" as const,
      statusLabel: "Screening knockout",
      screeningKnockout: true,
    },
  ],
  page: { nextCursor: null },
};

const reconfigureHiringProcessRequest = {
  stages: [
    { name: "Screening" },
    { name: "Interview" },
    { name: "Offer" },
  ],
};

const reconfigureEvaluationRubricRequest = {
  stages: [
    {
      stageId: EXAMPLE_TEMPLATE_STAGES[0].id,
      criteria: [
        {
          name: "Communication",
          description: "Clear written and verbal communication.",
        },
      ],
    },
  ],
};

const afterBasics = exampleJob({
  version: 2,
  ...updateJobBasicsRequest,
});

const afterRoleDetails = exampleJob({
  version: 3,
  ...updateJobBasicsRequest,
  ...updateJobRoleDetailsRequest,
});

const afterLocation = exampleJob({
  version: 4,
  ...updateJobBasicsRequest,
  ...updateJobRoleDetailsRequest,
  ...updateJobLocationWorkModeRequest,
});

const afterCompensation = exampleJob({
  version: 5,
  ...updateJobBasicsRequest,
  ...updateJobRoleDetailsRequest,
  ...updateJobLocationWorkModeRequest,
  ...updateJobCompensationRequest,
});

const afterRequisition = exampleJob({
  version: 6,
  ...updateJobBasicsRequest,
  ...updateJobRoleDetailsRequest,
  ...updateJobLocationWorkModeRequest,
  ...updateJobCompensationRequest,
  ...updateJobRequisitionRequest,
});

const afterHiringTeam = exampleJob({
  version: 7,
  ...updateJobBasicsRequest,
  ...updateJobRoleDetailsRequest,
  ...updateJobLocationWorkModeRequest,
  ...updateJobCompensationRequest,
  ...updateJobRequisitionRequest,
  ...updateJobHiringTeamRequest,
});

const afterCandidateForm = exampleJob({
  version: 8,
  ...updateJobBasicsRequest,
  ...updateJobRoleDetailsRequest,
  ...updateJobLocationWorkModeRequest,
  ...updateJobCompensationRequest,
  ...updateJobRequisitionRequest,
  ...updateJobHiringTeamRequest,
  screeningQuestions: exampleScreeningQuestions.map((question) => ({
    ...question,
  })),
});

const emptyTemplate = exampleJobTemplate({ version: 1 });

const templateAfterBasics = exampleJobTemplate({
  version: 2,
  ...updateJobBasicsRequest,
});

const templateAfterRoleDetails = exampleJobTemplate({
  version: 3,
  ...updateJobBasicsRequest,
  ...updateJobRoleDetailsRequest,
});

const templateAfterLocation = exampleJobTemplate({
  version: 4,
  ...updateJobBasicsRequest,
  ...updateJobRoleDetailsRequest,
  ...updateJobLocationWorkModeRequest,
});

const templateAfterCompensation = exampleJobTemplate({
  version: 5,
  ...updateJobBasicsRequest,
  ...updateJobRoleDetailsRequest,
  ...updateJobLocationWorkModeRequest,
  ...updateJobCompensationRequest,
});

const templateAfterRequisition = exampleJobTemplate({
  version: 6,
  ...updateJobBasicsRequest,
  ...updateJobRoleDetailsRequest,
  ...updateJobLocationWorkModeRequest,
  ...updateJobCompensationRequest,
  businessJustification: updateJobRequisitionRequest.businessJustification,
  targetHireDate: updateJobRequisitionRequest.targetHireDate,
  costCenter: updateJobRequisitionRequest.costCenter,
});

const templateAfterHiringTeam = exampleJobTemplate({
  version: 7,
  ...updateJobBasicsRequest,
  ...updateJobRoleDetailsRequest,
  ...updateJobLocationWorkModeRequest,
  ...updateJobCompensationRequest,
  businessJustification: updateJobRequisitionRequest.businessJustification,
  targetHireDate: updateJobRequisitionRequest.targetHireDate,
  costCenter: updateJobRequisitionRequest.costCenter,
  ...updateJobHiringTeamRequest,
});

const templateAfterCandidateForm = exampleJobTemplate({
  version: 8,
  ...updateJobBasicsRequest,
  ...updateJobRoleDetailsRequest,
  ...updateJobLocationWorkModeRequest,
  ...updateJobCompensationRequest,
  businessJustification: updateJobRequisitionRequest.businessJustification,
  targetHireDate: updateJobRequisitionRequest.targetHireDate,
  costCenter: updateJobRequisitionRequest.costCenter,
  ...updateJobHiringTeamRequest,
  screeningQuestions: exampleScreeningQuestions.map((question) => ({
    ...question,
  })),
});

const templateFromJob = exampleJobTemplate({
  version: 1,
  stages: EXAMPLE_TEMPLATE_STAGES.map((stage) => ({ ...stage })),
  title: null,
  hiringManagerName: null,
  targetHireDate: null,
});

const jobFromTemplate = exampleJob({
  version: 1,
  id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  title: "Staff Engineer — Squad A",
  sourcedFromTemplateId: EXAMPLE_TEMPLATE_ID,
  sourcedFromJobId: null,
  stages: EXAMPLE_TEMPLATE_STAGES.map((stage) => ({ ...stage })),
});

const duplicatedJob = exampleJob({
  version: 1,
  id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
  title: "Staff Engineer — Copy",
  sourcedFromTemplateId: null,
  sourcedFromJobId: EXAMPLE_JOB_ID,
});

export const OPENAPI_JOB_SECTION_EXAMPLES = [
  {
    path: "/v1/jobs/{jobId}/basics",
    operationId: "updateJobBasics",
    requestKey: "updateJobBasicsRequest",
    responseKey: "updateJobBasicsResponse",
  },
  {
    path: "/v1/jobs/{jobId}/role-details",
    operationId: "updateJobRoleDetails",
    requestKey: "updateJobRoleDetailsRequest",
    responseKey: "updateJobRoleDetailsResponse",
  },
  {
    path: "/v1/jobs/{jobId}/location-work-mode",
    operationId: "updateJobLocationWorkMode",
    requestKey: "updateJobLocationWorkModeRequest",
    responseKey: "updateJobLocationWorkModeResponse",
  },
  {
    path: "/v1/jobs/{jobId}/compensation",
    operationId: "updateJobCompensation",
    requestKey: "updateJobCompensationRequest",
    responseKey: "updateJobCompensationResponse",
  },
  {
    path: "/v1/jobs/{jobId}/requisition",
    operationId: "updateJobRequisition",
    requestKey: "updateJobRequisitionRequest",
    responseKey: "updateJobRequisitionResponse",
  },
  {
    path: "/v1/jobs/{jobId}/hiring-team",
    operationId: "updateJobHiringTeam",
    requestKey: "updateJobHiringTeamRequest",
    responseKey: "updateJobHiringTeamResponse",
  },
  {
    path: "/v1/jobs/{jobId}/candidate-form",
    operationId: "updateJobCandidateForm",
    requestKey: "updateJobCandidateFormRequest",
    responseKey: "updateJobCandidateFormResponse",
  },
] as const;

export const OPENAPI_JOB_TEMPLATE_SECTION_EXAMPLES = [
  {
    path: "/v1/job-templates/{templateId}/basics",
    operationId: "updateJobTemplateBasics",
    requestKey: "updateJobTemplateBasicsRequest",
    responseKey: "updateJobTemplateBasicsResponse",
  },
  {
    path: "/v1/job-templates/{templateId}/role-details",
    operationId: "updateJobTemplateRoleDetails",
    requestKey: "updateJobTemplateRoleDetailsRequest",
    responseKey: "updateJobTemplateRoleDetailsResponse",
  },
  {
    path: "/v1/job-templates/{templateId}/location-work-mode",
    operationId: "updateJobTemplateLocationWorkMode",
    requestKey: "updateJobTemplateLocationWorkModeRequest",
    responseKey: "updateJobTemplateLocationWorkModeResponse",
  },
  {
    path: "/v1/job-templates/{templateId}/compensation",
    operationId: "updateJobTemplateCompensation",
    requestKey: "updateJobTemplateCompensationRequest",
    responseKey: "updateJobTemplateCompensationResponse",
  },
  {
    path: "/v1/job-templates/{templateId}/requisition",
    operationId: "updateJobTemplateRequisition",
    requestKey: "updateJobTemplateRequisitionRequest",
    responseKey: "updateJobTemplateRequisitionResponse",
  },
  {
    path: "/v1/job-templates/{templateId}/hiring-team",
    operationId: "updateJobTemplateHiringTeam",
    requestKey: "updateJobTemplateHiringTeamRequest",
    responseKey: "updateJobTemplateHiringTeamResponse",
  },
  {
    path: "/v1/job-templates/{templateId}/candidate-form",
    operationId: "updateJobTemplateCandidateForm",
    requestKey: "updateJobTemplateCandidateFormRequest",
    responseKey: "updateJobTemplateCandidateFormResponse",
  },
] as const;

export const OPENAPI_EXAMPLES = {
  createJobRequest: {
    title: "Staff Engineer",
  },
  createJobResponse: toJobRepresentation(exampleJob({ version: 1 })),
  updateJobBasicsRequest,
  updateJobBasicsResponse: toJobRepresentation(afterBasics),
  updateJobRoleDetailsRequest,
  updateJobRoleDetailsResponse: toJobRepresentation(afterRoleDetails),
  updateJobLocationWorkModeRequest,
  updateJobLocationWorkModeResponse: toJobRepresentation(afterLocation),
  updateJobCompensationRequest,
  updateJobCompensationResponse: toJobRepresentation(afterCompensation),
  updateJobRequisitionRequest,
  updateJobRequisitionResponse: toJobRepresentation(afterRequisition),
  updateJobHiringTeamRequest,
  updateJobHiringTeamResponse: toJobRepresentation(afterHiringTeam),
  updateJobCandidateFormRequest,
  updateJobCandidateFormResponse: toJobRepresentation(afterCandidateForm),
  createJobTemplateRequest: {
    name: "Staff Engineer Blueprint",
  },
  createJobTemplateResponse: toJobTemplateRepresentation(emptyTemplate),
  updateJobTemplateBasicsRequest: updateJobBasicsRequest,
  updateJobTemplateBasicsResponse: toJobTemplateRepresentation(
    templateAfterBasics,
  ),
  updateJobTemplateRoleDetailsRequest: updateJobRoleDetailsRequest,
  updateJobTemplateRoleDetailsResponse: toJobTemplateRepresentation(
    templateAfterRoleDetails,
  ),
  updateJobTemplateLocationWorkModeRequest: updateJobLocationWorkModeRequest,
  updateJobTemplateLocationWorkModeResponse: toJobTemplateRepresentation(
    templateAfterLocation,
  ),
  updateJobTemplateCompensationRequest: updateJobCompensationRequest,
  updateJobTemplateCompensationResponse: toJobTemplateRepresentation(
    templateAfterCompensation,
  ),
  updateJobTemplateRequisitionRequest: updateJobRequisitionRequest,
  updateJobTemplateRequisitionResponse: toJobTemplateRepresentation(
    templateAfterRequisition,
  ),
  updateJobTemplateHiringTeamRequest: updateJobHiringTeamRequest,
  updateJobTemplateHiringTeamResponse: toJobTemplateRepresentation(
    templateAfterHiringTeam,
  ),
  updateJobTemplateCandidateFormRequest: updateJobCandidateFormRequest,
  updateJobTemplateCandidateFormResponse: toJobTemplateRepresentation(
    templateAfterCandidateForm,
  ),
  reconfigureJobTemplateHiringProcessRequest: reconfigureHiringProcessRequest,
  reconfigureJobTemplateHiringProcessResponse: toJobTemplateRepresentation(
    exampleJobTemplate({
      version: 9,
      ...updateJobBasicsRequest,
      ...updateJobRoleDetailsRequest,
      ...updateJobLocationWorkModeRequest,
      ...updateJobCompensationRequest,
      businessJustification: updateJobRequisitionRequest.businessJustification,
      targetHireDate: updateJobRequisitionRequest.targetHireDate,
      costCenter: updateJobRequisitionRequest.costCenter,
      ...updateJobHiringTeamRequest,
      screeningQuestions: exampleScreeningQuestions.map((question) => ({
        ...question,
      })),
      stages: EXAMPLE_TEMPLATE_STAGES.map((stage) => ({ ...stage })),
    }),
  ),
  reconfigureJobTemplateEvaluationRubricRequest:
    reconfigureEvaluationRubricRequest,
  reconfigureJobTemplateEvaluationRubricResponse: toJobTemplateRepresentation(
    exampleJobTemplate({
      version: 10,
      ...updateJobBasicsRequest,
      ...updateJobRoleDetailsRequest,
      ...updateJobLocationWorkModeRequest,
      ...updateJobCompensationRequest,
      businessJustification: updateJobRequisitionRequest.businessJustification,
      targetHireDate: updateJobRequisitionRequest.targetHireDate,
      costCenter: updateJobRequisitionRequest.costCenter,
      ...updateJobHiringTeamRequest,
      screeningQuestions: exampleScreeningQuestions.map((question) => ({
        ...question,
      })),
      stages: EXAMPLE_TEMPLATE_STAGES.map((stage) => ({ ...stage })),
      criteria: [
        {
          id: "10101010-1010-4101-8101-101010101010",
          stageId: EXAMPLE_TEMPLATE_STAGES[0].id,
          name: "Communication",
          normalizedName: "communication",
          description: "Clear written and verbal communication.",
          position: 0,
        },
      ],
    }),
  ),
  createJobTemplateFromJobRequest: {
    jobId: EXAMPLE_JOB_ID,
    name: "Staff Engineer Blueprint",
  },
  createJobTemplateFromJobResponse: toJobTemplateRepresentation(templateFromJob),
  createJobFromTemplateRequest: {
    templateId: EXAMPLE_TEMPLATE_ID,
    title: "Staff Engineer — Squad A",
  },
  createJobFromTemplateResponse: toJobRepresentation(jobFromTemplate),
  duplicateJobRequest: {
    title: "Staff Engineer — Copy",
  },
  duplicateJobResponse: toJobRepresentation(duplicatedJob),
  createCandidateRequest: {
    name: "Ada Lovelace",
    email: "ada.lovelace@example.invalid",
  },
  createCandidateResponse: {
    id: EXAMPLE_CANDIDATE_ID,
    name: "Ada Lovelace",
    email: "ada.lovelace@example.invalid",
    version: 1,
    createdAt: EXAMPLE_CREATED_AT,
    updatedAt: EXAMPLE_CREATED_AT,
  },
  createApplicationRequest: {
    candidateId: EXAMPLE_CANDIDATE_ID,
    jobId: EXAMPLE_JOB_ID,
    resumeSnapshot: "Experienced engineer with distributed systems focus.",
    screeningAnswers: createApplicationActiveAnswers.map((answer) => ({
      ...answer,
    })),
  },
  createApplicationResponse: {
    id: EXAMPLE_APPLICATION_ID,
    candidateId: EXAMPLE_CANDIDATE_ID,
    jobId: EXAMPLE_JOB_ID,
    resumeSnapshot: "Experienced engineer with distributed systems focus.",
    status: "active" as const,
    currentStageId: EXAMPLE_STAGES[0].id,
    screeningAnswers: createApplicationActiveAnswerSnapshots.map((answer) => ({
      ...answer,
    })),
    version: 1,
    createdAt: EXAMPLE_CREATED_AT,
    updatedAt: EXAMPLE_CREATED_AT,
  },
  createApplicationKnockoutRequest: {
    candidateId: EXAMPLE_CANDIDATE_ID,
    jobId: EXAMPLE_JOB_ID,
    resumeSnapshot: "Experienced engineer with distributed systems focus.",
    screeningAnswers: createApplicationKnockoutAnswers.map((answer) => ({
      ...answer,
    })),
  },
  createApplicationKnockoutResponse: {
    id: EXAMPLE_APPLICATION_KNOCKOUT_ID,
    candidateId: EXAMPLE_CANDIDATE_ID,
    jobId: EXAMPLE_JOB_ID,
    resumeSnapshot: "Experienced engineer with distributed systems focus.",
    status: "rejected" as const,
    currentStageId: EXAMPLE_STAGES[0].id,
    screeningAnswers: createApplicationKnockoutAnswerSnapshots.map((answer) => ({
      ...answer,
    })),
    version: 1,
    createdAt: EXAMPLE_CREATED_AT,
    updatedAt: EXAMPLE_CREATED_AT,
  },
  requestCandidateAccessRequest,
  requestCandidateAccessResponse,
  verifyCandidateAccessRequest,
  verifyCandidateAccessResponse,
  revokeCandidateAccessSessionResponse,
  lastAccessChallengeResponse,
  jobApplyProjectionResponse,
  createCandidateApplicationRequest,
  createCandidateApplicationResponse,
  createCandidateApplicationKnockoutRequest,
  createCandidateApplicationKnockoutResponse,
  listMyApplicationsResponse,
  getMyApplicationResponse: createCandidateApplicationResponse,
  getMyApplicationKnockoutResponse: createCandidateApplicationKnockoutResponse,
} as const;
