import { describe, expect, it } from "vitest";

import {
  createApplication,
  moveApplication,
  type Application,
} from "../../src/domain/applications/application.js";
import {
  createDraftJob,
  openJob,
  reconfigureEvaluationRubric,
  withMandatoryJobSectionsComplete,
  type Job,
} from "../../src/domain/jobs/job.js";

const FIXED_NOW = new Date("2026-07-18T13:00:00.000Z");
const MOVE_AT = new Date("2026-07-18T15:00:00.000Z");
const APPLICATION_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CANDIDATE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ACTOR_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const TRANSITION_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const DECISION_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const FOREIGN_STAGE_ID = "ffffffff-ffff-4fff-8fff-ffffffffffff";

describe("Move Application between Stages [ATS-DOM-013][ATS-DOM-014][ATS-DOM-015]", () => {
  it("advances, skips, and returns between distinct Stages with Transition and Decision", () => {
    const job = openJobWithRubric();
    const application = activeApplication(job);
    const [screening, interview, offer] = sortedStages(job);
    if (
      screening === undefined ||
      interview === undefined ||
      offer === undefined
    ) {
      throw new Error("expected three stages");
    }

    const advanced = moveApplication({
      application,
      stages: job.stages,
      targetStageId: interview.id,
      justification: "Ready for interview",
      expectedVersion: 1,
      actorId: ACTOR_ID,
      citedEvaluationIds: [],
      createId: sequentialIds([TRANSITION_ID, DECISION_ID]),
      now: () => MOVE_AT,
    });

    expect(advanced).toEqual({
      ok: true,
      application: {
        ...application,
        currentStageId: interview.id,
        version: 2,
        updatedAt: MOVE_AT,
      } satisfies Application,
      stageTransition: {
        id: TRANSITION_ID,
        applicationId: APPLICATION_ID,
        fromStageId: screening.id,
        toStageId: interview.id,
        actorId: ACTOR_ID,
        occurredAt: MOVE_AT,
      },
      decision: {
        id: DECISION_ID,
        applicationId: APPLICATION_ID,
        kind: "stage_move",
        justification: "Ready for interview",
        actorId: ACTOR_ID,
        occurredAt: MOVE_AT,
        citedEvaluationIds: [],
        stageTransitionId: TRANSITION_ID,
      },
    });

    const skipped = moveApplication({
      application: advanced.ok ? advanced.application : application,
      stages: job.stages,
      targetStageId: offer.id,
      justification: "Skip to offer",
      expectedVersion: 2,
      actorId: ACTOR_ID,
      citedEvaluationIds: [],
      createId: sequentialIds([
        "11111111-1111-4111-8111-111111111101",
        "11111111-1111-4111-8111-111111111102",
      ]),
      now: () => MOVE_AT,
    });
    expect(skipped.ok).toBe(true);
    if (!skipped.ok) {
      return;
    }
    expect(skipped.stageTransition.fromStageId).toBe(interview.id);
    expect(skipped.stageTransition.toStageId).toBe(offer.id);

    const returned = moveApplication({
      application: skipped.application,
      stages: job.stages,
      targetStageId: screening.id,
      justification: "Return to screening",
      expectedVersion: 3,
      actorId: ACTOR_ID,
      citedEvaluationIds: ["99999999-9999-4999-8999-999999999999"],
      createId: sequentialIds([
        "11111111-1111-4111-8111-111111111103",
        "11111111-1111-4111-8111-111111111104",
      ]),
      now: () => MOVE_AT,
    });
    expect(returned.ok).toBe(true);
    if (!returned.ok) {
      return;
    }
    expect(returned.application.currentStageId).toBe(screening.id);
    expect(returned.decision.citedEvaluationIds).toEqual([
      "99999999-9999-4999-8999-999999999999",
    ]);
  });

  it("rejects same Stage, foreign Stage, terminal Application, blank justification, and version conflict", () => {
    const job = openJobWithRubric();
    const application = activeApplication(job);
    const stages = sortedStages(job);
    const screening = stages[0];
    const interview = stages[1];
    if (screening === undefined || interview === undefined) {
      throw new Error("expected stages");
    }

    expect(
      moveApplication({
        application,
        stages: job.stages,
        targetStageId: screening.id,
        justification: "Stay put",
        expectedVersion: 1,
        actorId: ACTOR_ID,
        citedEvaluationIds: [],
        createId: sequentialIds([TRANSITION_ID, DECISION_ID]),
        now: () => MOVE_AT,
      }),
    ).toEqual({ ok: false, code: "same_stage" });

    expect(
      moveApplication({
        application,
        stages: job.stages,
        targetStageId: FOREIGN_STAGE_ID,
        justification: "Wrong job stage",
        expectedVersion: 1,
        actorId: ACTOR_ID,
        citedEvaluationIds: [],
        createId: sequentialIds([TRANSITION_ID, DECISION_ID]),
        now: () => MOVE_AT,
      }),
    ).toEqual({ ok: false, code: "stage_not_in_process" });

    expect(
      moveApplication({
        application: { ...application, status: "hired" },
        stages: job.stages,
        targetStageId: interview.id,
        justification: "Already hired",
        expectedVersion: 1,
        actorId: ACTOR_ID,
        citedEvaluationIds: [],
        createId: sequentialIds([TRANSITION_ID, DECISION_ID]),
        now: () => MOVE_AT,
      }),
    ).toEqual({ ok: false, code: "application_not_active" });

    expect(
      moveApplication({
        application,
        stages: job.stages,
        targetStageId: interview.id,
        justification: "   ",
        expectedVersion: 1,
        actorId: ACTOR_ID,
        citedEvaluationIds: [],
        createId: sequentialIds([TRANSITION_ID, DECISION_ID]),
        now: () => MOVE_AT,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      moveApplication({
        application,
        stages: job.stages,
        targetStageId: interview.id,
        justification: "Stale",
        expectedVersion: 99,
        actorId: ACTOR_ID,
        citedEvaluationIds: [],
        createId: sequentialIds([TRANSITION_ID, DECISION_ID]),
        now: () => MOVE_AT,
      }),
    ).toEqual({ ok: false, code: "version_conflict" });
  });
});

function activeApplication(job: Job): Application {
  const created = createApplication({
    candidateId: CANDIDATE_ID,
    job: { ...job, configurationFrozenAt: FIXED_NOW },
    resumeSnapshot: "Ada's resume",
    screeningAnswers: job.screeningQuestions.map((question) => {
      if (question.kind !== "free_text") {
        throw new Error("expected free_text Screening Question in fixture");
      }
      return { questionId: question.id, text: "yes" };
    }),
    hasExistingApplication: false,
    actorId: ACTOR_ID,
    createId: () => APPLICATION_ID,
    now: () => FIXED_NOW,
  });
  if (!created.ok) {
    throw new Error("expected application");
  }
  return created.application;
}

function sortedStages(job: Job) {
  return [...job.stages].sort((left, right) => left.position - right.position);
}

function sequentialIds(ids: string[]): () => string {
  let next = 0;
  return () => {
    const id = ids[next];
    if (id === undefined) {
      throw new Error("exhausted deterministic ids");
    }
    next += 1;
    return id;
  };
}

function openJobWithRubric(): Job {
  const ids = [
    "11111111-1111-4111-8111-111111111111",
    "22222222-2222-4222-8222-222222222222",
    "33333333-3333-4333-8333-333333333333",
    "44444444-4444-4444-8444-444444444444",
    "55555555-5555-4555-8555-555555555555",
    "66666666-6666-4666-8666-666666666666",
    "77777777-7777-4777-8777-777777777777",
    "88888888-8888-4888-8888-888888888888",
    "99999999-9999-4999-8999-999999999999",
  ];
  let index = 0;
  const createId = () => {
    const id = ids[index];
    if (id === undefined) {
      throw new Error("exhausted deterministic ids");
    }
    index += 1;
    return id;
  };
  const draft = createDraftJob({
    title: "Backend Engineer",
    createId,
    now: () => FIXED_NOW,
  });
  if (!draft.ok) {
    throw new Error("expected draft job");
  }

  const job = withMandatoryJobSectionsComplete(draft.job, createId);

  const withRubric = reconfigureEvaluationRubric({
    job,
    expectedVersion: job.version,
    stages: job.stages.map((stage) => ({
      stageId: stage.id,
      criteria: [
        {
          name: `Criterion for ${stage.name}`,
          description: `Evaluate ${stage.name}`,
        },
      ],
    })),
    createId,
    now: () => FIXED_NOW,
  });
  if (!withRubric.ok) {
    throw new Error("expected rubric");
  }

  const opened = openJob({
    job: withRubric.job,
    expectedVersion: withRubric.job.version,
    now: () => FIXED_NOW,
  });
  if (!opened.ok) {
    throw new Error("expected open job");
  }
  return opened.job;
}
