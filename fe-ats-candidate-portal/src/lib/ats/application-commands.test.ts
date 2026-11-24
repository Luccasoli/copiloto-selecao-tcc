import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/client";
import type { CandidateApplicationDto } from "../api/candidate-applications";
import { createApplicationCommands } from "./application-commands";
import { applicationKeys } from "./application-queries";

vi.mock("../api/candidate-applications", () => ({
  getJobApplyProjection: vi.fn(),
  createCandidateApplication: vi.fn(),
  listMyApplications: vi.fn(),
  getMyApplication: vi.fn(),
}));

import {
  createCandidateApplication,
  getMyApplication,
  listMyApplications,
} from "../api/candidate-applications";

const createMock = vi.mocked(createCandidateApplication);
const listMock = vi.mocked(listMyApplications);
const getMock = vi.mocked(getMyApplication);

const SESSION = "tok-session";
const CANDIDATE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const JOB_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function applicationDto(overrides: Partial<CandidateApplicationDto> = {}): CandidateApplicationDto {
  return {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    candidateId: CANDIDATE_ID,
    jobId: JOB_ID,
    jobTitle: "Backend Engineer",
    resumeSnapshot: "Ada resume",
    status: "active",
    statusLabel: "Active",
    screeningAnswers: [
      { questionId: "q-text", prompt: "Describe a system", text: "Systems" },
      {
        questionId: "q-choice",
        prompt: "Authorized?",
        optionId: "opt-yes",
        optionLabel: "Sim",
      },
    ],
    screeningKnockout: false,
    version: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("createApplicationCommands", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    createMock.mockReset();
    listMock.mockReset();
    getMock.mockReset();
    queryClient.setQueryData(applicationKeys.applyProjection(CANDIDATE_ID, JOB_ID), {
      jobId: JOB_ID,
      title: "Backend Engineer",
      screening: [
        { id: "q-text", prompt: "Describe a system", position: 1, kind: "free_text" as const },
        {
          id: "q-choice",
          prompt: "Authorized?",
          position: 2,
          kind: "single_choice" as const,
          options: [
            { id: "opt-yes", label: "Sim" },
            { id: "opt-no", label: "Não" },
          ],
        },
      ],
    });
  });

  it("refuses blank resume before calling the API", async () => {
    const commands = createApplicationCommands({
      queryClient,
      sessionToken: SESSION,
      candidateId: CANDIDATE_ID,
    });

    const result = await commands.createApplication({
      jobId: JOB_ID,
      resumeSnapshot: "   ",
      answers: [
        { questionId: "q-text", value: "Systems" },
        { questionId: "q-choice", value: "opt-yes" },
      ],
    });

    expect(result).toEqual({ ok: false, error: "O Resume Snapshot não pode ficar vazio." });
    expect(createMock).not.toHaveBeenCalled();
  });

  it("maps UI answers and caches an active Application", async () => {
    createMock.mockResolvedValue(applicationDto());
    const commands = createApplicationCommands({
      queryClient,
      sessionToken: SESSION,
      candidateId: CANDIDATE_ID,
    });

    const result = await commands.createApplication({
      jobId: JOB_ID,
      resumeSnapshot: "  Ada resume  ",
      answers: [
        { questionId: "q-text", value: "Systems" },
        { questionId: "q-choice", value: "opt-yes" },
      ],
    });

    expect(createMock).toHaveBeenCalledWith(SESSION, {
      jobId: JOB_ID,
      resumeSnapshot: "Ada resume",
      screeningAnswers: [
        { questionId: "q-text", text: "Systems" },
        { questionId: "q-choice", optionId: "opt-yes" },
      ],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.application.id).toBe("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
      expect(result.knockedOut).toBe(false);
      expect(result.existed).toBe(false);
    }
    expect(
      queryClient.getQueryData(
        applicationKeys.detail(CANDIDATE_ID, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"),
      ),
    ).toMatchObject({
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      status: "active",
      screeningKnockout: false,
    });
  });

  it("flags screening knockout on 201 rejected create", async () => {
    createMock.mockResolvedValue(
      applicationDto({
        status: "rejected",
        statusLabel: "Screening knockout",
        screeningKnockout: true,
        screeningAnswers: [
          { questionId: "q-text", prompt: "Describe a system", text: "Systems" },
          {
            questionId: "q-choice",
            prompt: "Authorized?",
            optionId: "opt-no",
            optionLabel: "Não",
          },
        ],
      }),
    );
    const commands = createApplicationCommands({
      queryClient,
      sessionToken: SESSION,
      candidateId: CANDIDATE_ID,
    });

    const result = await commands.createApplication({
      jobId: JOB_ID,
      resumeSnapshot: "Ada resume",
      answers: [
        { questionId: "q-text", value: "Systems" },
        { questionId: "q-choice", value: "opt-no" },
      ],
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.knockedOut).toBe(true);
      expect(result.application.screeningKnockout).toBe(true);
      expect(result.application.statusLabel).toBe("Screening knockout");
    }
  });

  it("on application_conflict resolves existing Application via list+get", async () => {
    createMock.mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "Conflict",
        status: 409,
        detail: "Application already exists for this Candidate and Job.",
        instance: "/v1/candidate-applications",
        code: "application_conflict",
        correlationId: "00000000-0000-4000-8000-000000000000",
      }),
    );
    listMock.mockResolvedValue({
      data: [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          jobId: JOB_ID,
          jobTitle: "Backend Engineer",
          status: "active",
          statusLabel: "Active",
          screeningKnockout: false,
        },
      ],
      page: { nextCursor: null },
    });
    getMock.mockResolvedValue(applicationDto());

    const commands = createApplicationCommands({
      queryClient,
      sessionToken: SESSION,
      candidateId: CANDIDATE_ID,
    });

    const result = await commands.createApplication({
      jobId: JOB_ID,
      resumeSnapshot: "Ada resume",
      answers: [
        { questionId: "q-text", value: "Systems" },
        { questionId: "q-choice", value: "opt-yes" },
      ],
    });

    expect(listMock).toHaveBeenCalledWith(SESSION);
    expect(getMock).toHaveBeenCalledWith(SESSION, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.existed).toBe(true);
      expect(result.application.id).toBe("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    }
  });

  it("formats API problems as error strings", async () => {
    createMock.mockRejectedValue(
      new ApiError({
        type: "about:blank",
        title: "Conflict",
        status: 409,
        detail: "Job is not open.",
        instance: "/v1/candidate-applications",
        code: "job_not_open",
        correlationId: "00000000-0000-4000-8000-000000000000",
      }),
    );
    const commands = createApplicationCommands({
      queryClient,
      sessionToken: SESSION,
      candidateId: CANDIDATE_ID,
    });

    const result = await commands.createApplication({
      jobId: JOB_ID,
      resumeSnapshot: "Ada resume",
      answers: [
        { questionId: "q-text", value: "Systems" },
        { questionId: "q-choice", value: "opt-yes" },
      ],
    });

    expect(result).toEqual({
      ok: false,
      error: "Este Job não está aberto para candidaturas.",
    });
  });
});
