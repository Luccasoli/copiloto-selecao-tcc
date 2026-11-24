import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import type { CandidateApplicationDto } from "../api/candidate-applications";
import {
  applicationKeys,
  prependApplicationInList,
  writeApplicationToCache,
} from "./application-queries";
import type { CandidateApplication } from "./application-types";

const CANDIDATE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function applicationDto(overrides: Partial<CandidateApplicationDto> = {}): CandidateApplicationDto {
  return {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    candidateId: CANDIDATE_ID,
    jobId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    jobTitle: "Backend Engineer",
    resumeSnapshot: "Ada resume",
    status: "active",
    statusLabel: "Active",
    screeningAnswers: [
      { questionId: "q-text", prompt: "Describe a system", text: "Systems" },
    ],
    screeningKnockout: false,
    version: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function listItemFrom(app: CandidateApplication) {
  return {
    id: app.id,
    jobId: app.jobId,
    jobTitle: app.jobTitle,
    status: app.status,
    statusLabel: app.statusLabel,
    screeningKnockout: app.screeningKnockout,
  };
}

describe("application query cache helpers", () => {
  it("writeApplicationToCache stores mapped detail under session identity", () => {
    const queryClient = new QueryClient();
    const application = writeApplicationToCache(queryClient, CANDIDATE_ID, applicationDto());

    expect(
      queryClient.getQueryData(applicationKeys.detail(CANDIDATE_ID, application.id)),
    ).toMatchObject({
      id: application.id,
      jobTitle: "Backend Engineer",
      answers: [{ questionId: "q-text", prompt: "Describe a system", value: "Systems" }],
    });
  });

  it("prependApplicationInList prepends once when list cache exists", () => {
    const queryClient = new QueryClient();
    const application = writeApplicationToCache(queryClient, CANDIDATE_ID, applicationDto());
    queryClient.setQueryData(applicationKeys.list(CANDIDATE_ID), []);

    prependApplicationInList(queryClient, CANDIDATE_ID, application);
    prependApplicationInList(queryClient, CANDIDATE_ID, application);

    expect(queryClient.getQueryData(applicationKeys.list(CANDIDATE_ID))).toEqual([
      listItemFrom(application),
    ]);
  });

  it("prependApplicationInList is a no-op when list cache is missing", () => {
    const queryClient = new QueryClient();
    const application = writeApplicationToCache(queryClient, CANDIDATE_ID, applicationDto());

    prependApplicationInList(queryClient, CANDIDATE_ID, application);

    expect(queryClient.getQueryData(applicationKeys.list(CANDIDATE_ID))).toBeUndefined();
  });
});
