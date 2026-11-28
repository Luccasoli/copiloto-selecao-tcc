import { describe, expect, it } from "vitest";
import {
  mapApplicationDetailDto,
  mapApplicationDto,
  mergeDecisionIntoApplication,
  mergeEvaluationIntoApplication,
  mergeMoveIntoApplication,
} from "./application-mapper";
import type {
  ApplicationDetailDto,
  ApplicationDto,
  EvaluationSubmitDto,
} from "./applications";

const baseApp: ApplicationDto = {
  id: "app-1",
  candidateId: "cand-1",
  jobId: "job-1",
  resumeSnapshot: "resume",
  status: "active",
  currentStageId: "stage-b",
  screeningAnswers: [{ questionId: "q-1", text: "Hello" }],
  version: 2,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
};

describe("application-mapper", () => {
  it("maps ApplicationDto without history", () => {
    const app = mapApplicationDto(baseApp);
    expect(app).toMatchObject({
      id: "app-1",
      candidateId: "cand-1",
      jobId: "job-1",
      status: "active",
      currentStageId: "stage-b",
      screeningAnswers: [{ questionId: "q-1", text: "Hello" }],
      stageTransitions: [],
      decisions: [],
    });
  });

  it("maps detail history and attaches move justification onto StageTransition", () => {
    const detail: ApplicationDetailDto = {
      ...baseApp,
      candidate: {
        id: "cand-1",
        name: "Ada",
        email: "ada@example.com",
        version: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      job: {
        id: "job-1",
        title: "Engineer",
        status: "open",
        version: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        screeningQuestions: [],
        hiringProcess: {
          stages: [
            { id: "stage-a", name: "Screen" },
            { id: "stage-b", name: "Interview" },
          ],
        },
        evaluationRubric: { stages: [] },
        jobSections: {},
      },
      stageTransitions: [
        {
          id: "tr-1",
          applicationId: "app-1",
          fromStageId: "stage-a",
          toStageId: "stage-b",
          actorId: "ada",
          occurredAt: "2026-01-02T00:00:00.000Z",
        },
      ],
      decisions: [
        {
          id: "dec-1",
          applicationId: "app-1",
          kind: "stage_move",
          justification: "Strong screen",
          actorId: "ada",
          occurredAt: "2026-01-02T00:00:00.000Z",
          citedEvaluationIds: [],
          stageTransitionId: "tr-1",
        },
      ],
      evaluations: [],
      interviews: [],
      notes: [],
    };

    const mapped = mapApplicationDetailDto(detail);
    expect(mapped.application.stageTransitions[0]).toMatchObject({
      id: "tr-1",
      justification: "Strong screen",
      at: "2026-01-02T00:00:00.000Z",
    });
    expect(mapped.application.decisions[0]).toMatchObject({
      kind: "stage_move",
      justification: "Strong screen",
      at: "2026-01-02T00:00:00.000Z",
    });
    expect(mapped.application.evaluations).toEqual([]);
    expect(mapped.candidate.name).toBe("Ada");
    expect(mapped.job.title).toBe("Engineer");
  });

  it("maps official evaluations with recommendation, responses, and supersede", () => {
    const detail: ApplicationDetailDto = {
      ...baseApp,
      candidate: {
        id: "cand-1",
        name: "Ada",
        email: "ada@example.com",
        version: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      job: {
        id: "job-1",
        title: "Engineer",
        status: "open",
        version: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        screeningQuestions: [],
        hiringProcess: {
          stages: [{ id: "stage-b", name: "Interview" }],
        },
        evaluationRubric: { stages: [] },
        jobSections: {},
      },
      stageTransitions: [],
      decisions: [],
      evaluations: [
        {
          id: "eval-1",
          applicationId: "app-1",
          stageId: "stage-b",
          actorId: "ada",
          recommendation: "yes",
          responses: [
            {
              criterionId: "crit-1",
              score: 4,
              evidence: "Solid system design answers.",
            },
          ],
          supersedesEvaluationId: null,
          recordedAt: "2026-01-03T00:00:00.000Z",
        },
        {
          id: "eval-2",
          applicationId: "app-1",
          stageId: "stage-b",
          actorId: "ada",
          recommendation: "strong_yes",
          responses: [
            {
              criterionId: "crit-1",
              score: 5,
              evidence: "Corrected: outstanding depth.",
            },
          ],
          supersedesEvaluationId: "eval-1",
          recordedAt: "2026-01-04T00:00:00.000Z",
        },
      ],
      interviews: [],
      notes: [],
    };

    const mapped = mapApplicationDetailDto(detail);
    expect(mapped.application.evaluations).toEqual([
      {
        id: "eval-1",
        stageId: "stage-b",
        actorId: "ada",
        recommendation: "yes",
        responses: [
          {
            criterionId: "crit-1",
            score: 4,
            evidence: "Solid system design answers.",
          },
        ],
        supersedesEvaluationId: null,
        recordedAt: "2026-01-03T00:00:00.000Z",
      },
      {
        id: "eval-2",
        stageId: "stage-b",
        actorId: "ada",
        recommendation: "strong_yes",
        responses: [
          {
            criterionId: "crit-1",
            score: 5,
            evidence: "Corrected: outstanding depth.",
          },
        ],
        supersedesEvaluationId: "eval-1",
        recordedAt: "2026-01-04T00:00:00.000Z",
      },
    ]);
  });

  it("merges move and decision responses into cached Application", () => {
    const previous = mapApplicationDto({ ...baseApp, status: "active", currentStageId: "stage-a" });
    const afterMove = mergeMoveIntoApplication(
      previous,
      { ...baseApp, currentStageId: "stage-b", version: 3 },
      {
        id: "tr-2",
        applicationId: "app-1",
        fromStageId: "stage-a",
        toStageId: "stage-b",
        actorId: "ben",
        occurredAt: "2026-01-03T00:00:00.000Z",
      },
      {
        id: "dec-2",
        applicationId: "app-1",
        kind: "stage_move",
        justification: "Ready",
        actorId: "ben",
        occurredAt: "2026-01-03T00:00:00.000Z",
        citedEvaluationIds: [],
        stageTransitionId: "tr-2",
      },
    );
    expect(afterMove.currentStageId).toBe("stage-b");
    expect(afterMove.stageTransitions).toHaveLength(1);
    expect(afterMove.decisions).toHaveLength(1);

    const afterHire = mergeDecisionIntoApplication(
      afterMove,
      { ...baseApp, status: "hired", version: 4 },
      {
        id: "dec-3",
        applicationId: "app-1",
        kind: "hire",
        justification: "Offer accepted",
        actorId: "ada",
        occurredAt: "2026-01-04T00:00:00.000Z",
        citedEvaluationIds: [],
        stageTransitionId: null,
      },
    );
    expect(afterHire.status).toBe("hired");
    expect(afterHire.decisions).toHaveLength(2);
    expect(afterHire.stageTransitions).toHaveLength(1);
  });

  it("merges submitted evaluation into cached Application history", () => {
    const previous = mapApplicationDto(baseApp, null, {
      evaluations: [
        {
          id: "eval-1",
          stageId: "stage-b",
          actorId: "ada",
          recommendation: "yes",
          responses: [{ criterionId: "crit-1", score: 4, evidence: "Solid" }],
          supersedesEvaluationId: null,
          recordedAt: "2026-01-03T00:00:00.000Z",
        },
      ],
    });
    const submitted: EvaluationSubmitDto = {
      id: "eval-2",
      version: 2,
      createdAt: baseApp.createdAt,
      updatedAt: baseApp.updatedAt,
      applicationId: "app-1",
      stageId: "stage-b",
      actorId: "ada",
      recommendation: "strong_yes",
      responses: [{ criterionId: "crit-1", score: 5, evidence: "Outstanding" }],
      supersedesEvaluationId: "eval-1",
      recordedAt: "2026-01-04T00:00:00.000Z",
      application: baseApp,
    };

    const after = mergeEvaluationIntoApplication(
      previous,
      submitted,
      '"application:app-1:2"',
    );

    expect(after.evaluations).toHaveLength(2);
    expect(after.evaluations[1]).toEqual({
      id: "eval-2",
      stageId: "stage-b",
      actorId: "ada",
      recommendation: "strong_yes",
      responses: [{ criterionId: "crit-1", score: 5, evidence: "Outstanding" }],
      supersedesEvaluationId: "eval-1",
      recordedAt: "2026-01-04T00:00:00.000Z",
    });
    expect(after.status).toBe("active");
    expect(after.currentStageId).toBe("stage-b");
  });

  it("dedupes evaluation id when merging the same submit twice", () => {
    const previous = mapApplicationDto(baseApp, null, {
      evaluations: [
        {
          id: "eval-2",
          stageId: "stage-b",
          actorId: "ada",
          recommendation: "strong_yes",
          responses: [{ criterionId: "crit-1", score: 5, evidence: "Outstanding" }],
          supersedesEvaluationId: "eval-1",
          recordedAt: "2026-01-04T00:00:00.000Z",
        },
      ],
    });
    const submitted: EvaluationSubmitDto = {
      id: "eval-2",
      version: 2,
      createdAt: baseApp.createdAt,
      updatedAt: baseApp.updatedAt,
      applicationId: "app-1",
      stageId: "stage-b",
      actorId: "ada",
      recommendation: "strong_yes",
      responses: [{ criterionId: "crit-1", score: 5, evidence: "Outstanding" }],
      supersedesEvaluationId: "eval-1",
      recordedAt: "2026-01-04T00:00:00.000Z",
      application: baseApp,
    };

    const after = mergeEvaluationIntoApplication(previous, submitted, '"application:app-1:2"');
    expect(after.evaluations).toHaveLength(1);
    expect(after.evaluations[0]?.id).toBe("eval-2");
  });
});
