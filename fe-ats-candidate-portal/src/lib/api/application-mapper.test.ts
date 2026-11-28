import { describe, expect, it } from "vitest";
import {
  mapApplyProjectionDto,
  mapCandidateApplicationDto,
  mapCandidateApplicationListItemDto,
  toScreeningAnswerInputs,
} from "./application-mapper";
import type { CandidateApplicationDto, JobApplyProjectionDto } from "./candidate-applications";

describe("toScreeningAnswerInputs", () => {
  it("maps free_text value to text and single_choice value to optionId", () => {
    const questions = [
      { id: "q-text", kind: "free_text" as const },
      { id: "q-choice", kind: "single_choice" as const },
    ];
    const answers = [
      { questionId: "q-text", value: "  Distributed systems  " },
      { questionId: "q-choice", value: "opt-yes" },
    ];

    expect(toScreeningAnswerInputs(answers, questions)).toEqual([
      { questionId: "q-text", text: "Distributed systems" },
      { questionId: "q-choice", optionId: "opt-yes" },
    ]);
  });
});

describe("mapApplyProjectionDto", () => {
  it("maps lean apply projection into UI job shape", () => {
    const dto: JobApplyProjectionDto = {
      jobId: "11111111-1111-4111-8111-111111111111",
      title: "Backend Engineer",
      screeningQuestions: [
        {
          id: "22222222-2222-4222-8222-222222222222",
          prompt: "Years of experience?",
          position: 2,
          kind: "single_choice",
          options: [
            { id: "33333333-3333-4333-8333-333333333333", label: "1-3" },
            { id: "44444444-4444-4444-8444-444444444444", label: "3+" },
          ],
        },
        {
          id: "55555555-5555-4555-8555-555555555555",
          prompt: "Describe a system you designed.",
          position: 1,
          kind: "free_text",
        },
      ],
    };

    expect(mapApplyProjectionDto(dto)).toEqual({
      jobId: "11111111-1111-4111-8111-111111111111",
      title: "Backend Engineer",
      screening: [
        {
          id: "55555555-5555-4555-8555-555555555555",
          prompt: "Describe a system you designed.",
          position: 1,
          kind: "free_text",
        },
        {
          id: "22222222-2222-4222-8222-222222222222",
          prompt: "Years of experience?",
          position: 2,
          kind: "single_choice",
          options: [
            { id: "33333333-3333-4333-8333-333333333333", label: "1-3" },
            { id: "44444444-4444-4444-8444-444444444444", label: "3+" },
          ],
        },
      ],
    });
  });
});

describe("mapCandidateApplicationListItemDto", () => {
  it("maps list row into UI list item", () => {
    expect(
      mapCandidateApplicationListItemDto({
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        jobId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        jobTitle: "Backend Engineer",
        status: "active",
        statusLabel: "Active",
        screeningKnockout: false,
      }),
    ).toEqual({
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      jobId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      jobTitle: "Backend Engineer",
      status: "active",
      statusLabel: "Active",
      screeningKnockout: false,
    });
  });
});

describe("mapCandidateApplicationDto", () => {
  it("maps representation into candidate Application UI type", () => {
    const dto: CandidateApplicationDto = {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      candidateId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      jobId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      jobTitle: "Backend Engineer",
      resumeSnapshot: "Ada resume",
      status: "rejected",
      statusLabel: "Screening knockout",
      screeningAnswers: [
        {
          questionId: "q-text",
          prompt: "Describe a system.",
          text: "Systems",
        },
        {
          questionId: "q-choice",
          prompt: "Authorized?",
          optionId: "opt-no",
          optionLabel: "No",
        },
      ],
      screeningKnockout: true,
      version: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    expect(mapCandidateApplicationDto(dto)).toEqual({
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      candidateId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      jobId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      jobTitle: "Backend Engineer",
      resumeSnapshot: "Ada resume",
      status: "rejected",
      statusLabel: "Screening knockout",
      answers: [
        {
          questionId: "q-text",
          prompt: "Describe a system.",
          value: "Systems",
        },
        {
          questionId: "q-choice",
          prompt: "Authorized?",
          value: "No",
        },
      ],
      screeningKnockout: true,
      version: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
  });
});
