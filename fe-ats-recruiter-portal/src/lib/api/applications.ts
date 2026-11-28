import { apiRequest, newIdempotencyKey, rememberEtag, type ApiOk } from "./client";
import type { JobDto } from "./jobs";
import type { CandidateDto } from "./candidates";

export type ScreeningAnswerDto =
  { questionId: string; text: string } | { questionId: string; optionId: string };

export type ApplicationStatusDto = "active" | "hired" | "rejected" | "withdrawn";

export type ApplicationDto = {
  id: string;
  candidateId: string;
  jobId: string;
  resumeSnapshot: string;
  status: ApplicationStatusDto;
  currentStageId: string;
  screeningAnswers: ScreeningAnswerDto[];
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type ApplicationCatalogDto = {
  id: string;
  candidateId: string;
  jobId: string;
  status: ApplicationStatusDto;
  currentStageId: string;
  currentStageName: string;
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
};

export type StageTransitionDto = {
  id: string;
  applicationId: string;
  fromStageId: string;
  toStageId: string;
  actorId: string;
  occurredAt: string;
};

export type ApplicationDecisionDto = {
  id: string;
  applicationId: string;
  kind: "stage_move" | "hire" | "reject" | "withdraw" | "reopen" | "screening_knockout";
  justification: string;
  actorId: string;
  occurredAt: string;
  citedEvaluationIds: string[];
  stageTransitionId: string | null;
};

export type EvaluationRecommendationDto = "strong_no" | "no" | "yes" | "strong_yes";

export type EvaluationResponseDto = {
  criterionId: string;
  score: number;
  evidence: string;
};

export type EvaluationHistoryItemDto = {
  id: string;
  applicationId: string;
  stageId: string;
  actorId: string;
  recommendation: EvaluationRecommendationDto;
  responses: EvaluationResponseDto[];
  supersedesEvaluationId: string | null;
  recordedAt: string;
};

export type ApplicationDetailDto = ApplicationDto & {
  candidate: CandidateDto;
  job: JobDto;
  stageTransitions: StageTransitionDto[];
  decisions: ApplicationDecisionDto[];
  evaluations?: EvaluationHistoryItemDto[];
  interviews?: unknown[];
  notes?: unknown[];
};

export type MoveApplicationDto = {
  id: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  application: ApplicationDto;
  stageTransition: StageTransitionDto;
  decision: ApplicationDecisionDto;
};

export type ApplicationStatusChangeDto = {
  id: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  application: ApplicationDto;
  decision: ApplicationDecisionDto;
};

/** 201 body from POST /v1/applications/{id}/evaluations */
export type EvaluationSubmitDto = EvaluationHistoryItemDto & {
  version: number;
  createdAt: string;
  updatedAt: string;
  application: ApplicationDto;
};

export type SubmitEvaluationBody = {
  recommendation: EvaluationRecommendationDto;
  responses: EvaluationResponseDto[];
  supersedesEvaluationId?: string;
};

function applicationResource(applicationId: string): string {
  return `/v1/applications/${applicationId}`;
}

export type ListApplicationsQuery = {
  jobId?: string;
  candidateId?: string;
  status?: ApplicationStatusDto;
  currentStageId?: string;
  limit?: number;
};

function listPath(query: ListApplicationsQuery = {}): string {
  const params = new URLSearchParams();
  if (query.jobId) params.set("jobId", query.jobId);
  if (query.candidateId) params.set("candidateId", query.candidateId);
  if (query.status) params.set("status", query.status);
  if (query.currentStageId) params.set("currentStageId", query.currentStageId);
  params.set("limit", String(query.limit ?? 100));
  const qs = params.toString();
  return `/v1/applications?${qs}`;
}

export async function listApplications(
  actorId: string,
  query: ListApplicationsQuery = {},
): Promise<ApiOk<ApplicationCatalogDto[]>> {
  const page = await apiRequest<{ data: ApplicationCatalogDto[] }>({
    method: "GET",
    path: listPath(query),
    actorId,
  });
  return {
    ok: true,
    data: page.data.data,
    etag: null,
    status: page.status,
  };
}

export async function getApplication(
  actorId: string,
  applicationId: string,
): Promise<ApiOk<ApplicationDetailDto>> {
  return apiRequest<ApplicationDetailDto>({
    method: "GET",
    path: applicationResource(applicationId),
    actorId,
    etagResource: applicationResource(applicationId),
  });
}

export async function createApplication(
  actorId: string,
  body: {
    candidateId: string;
    jobId: string;
    resumeSnapshot: string;
    screeningAnswers: ScreeningAnswerDto[];
  },
  idempotencyKey = newIdempotencyKey("create-application"),
): Promise<ApiOk<ApplicationDto>> {
  const result = await apiRequest<ApplicationDto>({
    method: "POST",
    path: "/v1/applications",
    actorId,
    body,
    idempotencyKey,
  });
  if (result.data?.id) {
    rememberEtag(applicationResource(result.data.id), result.etag);
  }
  return result;
}

export async function moveApplication(
  actorId: string,
  applicationId: string,
  body: { stageId: string; justification: string },
  idempotencyKey = newIdempotencyKey("move-application"),
): Promise<ApiOk<MoveApplicationDto>> {
  return apiRequest<MoveApplicationDto>({
    method: "POST",
    path: `${applicationResource(applicationId)}/move`,
    actorId,
    body,
    idempotencyKey,
    ifMatch: true,
    etagResource: applicationResource(applicationId),
    retryOn412: true,
  });
}

async function statusChange(
  actorId: string,
  applicationId: string,
  action: "hire" | "reject" | "withdraw" | "reopen",
  body: { justification?: string },
  idempotencyKey: string,
): Promise<ApiOk<ApplicationStatusChangeDto>> {
  return apiRequest<ApplicationStatusChangeDto>({
    method: "POST",
    path: `${applicationResource(applicationId)}/${action}`,
    actorId,
    body,
    idempotencyKey,
    ifMatch: true,
    etagResource: applicationResource(applicationId),
    retryOn412: true,
  });
}

export async function hireApplication(
  actorId: string,
  applicationId: string,
  body: { justification: string },
  idempotencyKey = newIdempotencyKey("hire-application"),
): Promise<ApiOk<ApplicationStatusChangeDto>> {
  return statusChange(actorId, applicationId, "hire", body, idempotencyKey);
}

export async function rejectApplication(
  actorId: string,
  applicationId: string,
  body: { justification: string },
  idempotencyKey = newIdempotencyKey("reject-application"),
): Promise<ApiOk<ApplicationStatusChangeDto>> {
  return statusChange(actorId, applicationId, "reject", body, idempotencyKey);
}

export async function withdrawApplication(
  actorId: string,
  applicationId: string,
  body: { justification?: string } = {},
  idempotencyKey = newIdempotencyKey("withdraw-application"),
): Promise<ApiOk<ApplicationStatusChangeDto>> {
  return statusChange(actorId, applicationId, "withdraw", body, idempotencyKey);
}

export async function reopenApplication(
  actorId: string,
  applicationId: string,
  body: { justification: string },
  idempotencyKey = newIdempotencyKey("reopen-application"),
): Promise<ApiOk<ApplicationStatusChangeDto>> {
  return statusChange(actorId, applicationId, "reopen", body, idempotencyKey);
}

export async function submitEvaluation(
  actorId: string,
  applicationId: string,
  body: SubmitEvaluationBody,
  idempotencyKey = newIdempotencyKey("submit-evaluation"),
): Promise<ApiOk<EvaluationSubmitDto>> {
  return apiRequest<EvaluationSubmitDto>({
    method: "POST",
    path: `${applicationResource(applicationId)}/evaluations`,
    actorId,
    body,
    idempotencyKey,
    ifMatch: true,
    etagResource: applicationResource(applicationId),
    retryOn412: true,
  });
}
