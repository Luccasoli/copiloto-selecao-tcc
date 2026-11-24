/** Minimal MCP DTOs aligned with be-ats query representations. */

export type ApplicationListItem = {
  id: string;
  candidateId: string;
  jobId: string;
  status: string;
  currentStageId: string;
  currentStageName: string;
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
};

export type ApplicationListPage = {
  data: ApplicationListItem[];
  nextCursor: string | null;
  hasMore: boolean;
};

/** Raw MCP listApplications payload (page wrapper or legacy top-level cursor). */
export type McpApplicationListPage = {
  data: ApplicationListItem[];
  page?: { nextCursor: string | null };
  nextCursor?: string | null;
};

export function normalizeApplicationListPage(
  value: McpApplicationListPage,
): ApplicationListPage {
  const nextCursor = value.page?.nextCursor ?? value.nextCursor ?? null;
  return {
    data: value.data,
    nextCursor,
    hasMore: nextCursor !== null,
  };
}

export type ScreeningTextAnswer = {
  questionId: string;
  prompt: string;
  text: string;
};

export type ScreeningOptionAnswer = {
  questionId: string;
  prompt: string;
  optionId: string;
  optionLabel: string;
};

export type ScreeningAnswer = ScreeningTextAnswer | ScreeningOptionAnswer;

export type JobStage = {
  id: string;
  name: string;
  position: number;
};

export type JobHiringProcess = {
  stages: JobStage[];
};

export type JobCriterion = {
  id: string;
  name: string;
  description: string;
  position: number;
};

export type EvaluationRubricStage = {
  stageId: string;
  criteria: JobCriterion[];
};

export type JobEvaluationRubric = {
  stages: EvaluationRubricStage[];
};

export type EmbeddedJobDetail = {
  id: string;
  title: string;
  status: string;
  version: number;
  hiringProcess: JobHiringProcess;
  evaluationRubric?: JobEvaluationRubric;
};

export type CandidateDetail = {
  id: string;
  name: string;
  email: string;
};

export type ApplicationDetail = {
  id: string;
  jobId: string;
  candidateId: string;
  status: string;
  currentStageId: string;
  version: number;
  resumeSnapshot: string;
  screeningAnswers: ScreeningAnswer[];
  candidate: CandidateDetail;
  job: EmbeddedJobDetail;
};

export type JobDetail = {
  id: string;
  title: string;
  status: string;
  version: number;
  hiringProcess: JobHiringProcess;
  evaluationRubric?: JobEvaluationRubric;
};

/**
 * The copilot evaluates only the screening stage: the first stage of the
 * hiring process, where the ATS places every new application. Later stages
 * have criteria (interviews, offers) that resume and screening answers
 * cannot support.
 */
export function isScreeningStage(application: ApplicationDetail): boolean {
  const first = [...application.job.hiringProcess.stages].sort(
    (left, right) => left.position - right.position,
  )[0];
  return first !== undefined && first.id === application.currentStageId;
}

export const STAGE_NOT_SCREENING_ERROR = {
  status: 409,
  code: "stage_not_screening",
  detail: "The copilot evaluates only applications in the screening (first) stage.",
} as const;

export function criteriaForStage(
  job: Pick<EmbeddedJobDetail, "evaluationRubric">,
  stageId: string,
): JobCriterion[] {
  const stages = job.evaluationRubric?.stages ?? [];
  const match = stages.find((stage) => stage.stageId === stageId);
  if (match === undefined) {
    return [];
  }
  return [...match.criteria].sort((left, right) => left.position - right.position);
}
