/** Thin HTTP for candidate apply + my-applications (session Bearer). */

import { apiRequest, newIdempotencyKey } from "./client";

export type ScreeningAnswerInputDto =
  { questionId: string; text: string } | { questionId: string; optionId: string };

export type ScreeningAnswerDto =
  | { questionId: string; prompt: string; text: string }
  | {
      questionId: string;
      prompt: string;
      optionId: string;
      optionLabel: string;
    };

export type ApplyProjectionQuestionDto =
  | {
      id: string;
      prompt: string;
      position: number;
      kind: "free_text";
    }
  | {
      id: string;
      prompt: string;
      position: number;
      kind: "single_choice";
      options: Array<{ id: string; label: string }>;
    };

export type JobApplyProjectionDto = {
  jobId: string;
  title: string;
  screeningQuestions: ApplyProjectionQuestionDto[];
};

export type CandidateApplicationStatus = "active" | "hired" | "rejected" | "withdrawn";

export type CandidateApplicationDto = {
  id: string;
  candidateId: string;
  jobId: string;
  jobTitle: string;
  resumeSnapshot: string;
  status: CandidateApplicationStatus;
  statusLabel: string;
  screeningAnswers: ScreeningAnswerDto[];
  screeningKnockout: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type CandidateApplicationListItemDto = {
  id: string;
  jobId: string;
  jobTitle: string;
  status: CandidateApplicationStatus;
  statusLabel: string;
  screeningKnockout: boolean;
};

export type CandidateApplicationListPageDto = {
  data: CandidateApplicationListItemDto[];
  page: { nextCursor: string | null };
};

export async function getJobApplyProjection(
  sessionToken: string,
  jobId: string,
): Promise<JobApplyProjectionDto> {
  const result = await apiRequest<JobApplyProjectionDto>({
    method: "GET",
    path: `/v1/jobs/${jobId}/apply`,
    sessionToken,
  });
  return result.data;
}

export async function createCandidateApplication(
  sessionToken: string,
  body: {
    jobId: string;
    resumeSnapshot: string;
    screeningAnswers: ScreeningAnswerInputDto[];
  },
  idempotencyKey = newIdempotencyKey("create-candidate-application"),
): Promise<CandidateApplicationDto> {
  const result = await apiRequest<CandidateApplicationDto>({
    method: "POST",
    path: "/v1/candidate-applications",
    sessionToken,
    body,
    idempotencyKey,
  });
  return result.data;
}

export async function listMyApplications(
  sessionToken: string,
): Promise<CandidateApplicationListPageDto> {
  const result = await apiRequest<CandidateApplicationListPageDto>({
    method: "GET",
    path: "/v1/me/applications",
    sessionToken,
  });
  return result.data;
}

export async function getMyApplication(
  sessionToken: string,
  applicationId: string,
): Promise<CandidateApplicationDto> {
  const result = await apiRequest<CandidateApplicationDto>({
    method: "GET",
    path: `/v1/me/applications/${applicationId}`,
    sessionToken,
  });
  return result.data;
}
