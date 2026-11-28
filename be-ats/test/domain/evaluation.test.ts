import { describe, expect, it } from "vitest";

import {
  createApplication,
  type Application,
} from "../../src/domain/applications/application.js";
import {
  submitEvaluation,
  type Evaluation,
} from "../../src/domain/evaluations/evaluation.js";
import {
  createDraftJob,
  openJob,
  reconfigureEvaluationRubric,
  withMandatoryJobSectionsComplete,
  type Job,
} from "../../src/domain/jobs/job.js";

const FIXED_NOW = new Date("2026-07-18T13:00:00.000Z");
const RECORDED_AT = new Date("2026-07-18T17:00:00.000Z");
const APPLICATION_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CANDIDATE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ACTOR_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const OTHER_ACTOR_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const EVALUATION_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const SUPERSEDING_ID = "ffffffff-ffff-4fff-8fff-ffffffffffff";

describe("Submit Evaluation [ATS-DOM-016][ATS-DOM-017][ATS-DOM-018]", () => {
  it("records a complete Evaluation for the current Stage without changing the Application", () => {
    const job = openJobWithRubric();
    const application = activeApplication(job);
    const screening = sortedStages(job)[0];
    if (screening === undefined) {
      throw new Error("expected screening stage");
    }
    const criteria = criteriaForStage(job, screening.id);
    const criterion = criteria[0];
    if (criterion === undefined) {
      throw new Error("expected criterion");
    }

    const submitted = submitEvaluation({
      application,
      expectedVersion: 1,
      stageCriteria: criteria,
      recommendation: "yes",
      responses: [
        {
          criterionId: criterion.id,
          score: 4,
          evidence: "Clear communication in screening",
        },
      ],
      actorId: ACTOR_ID,
      createId: () => EVALUATION_ID,
      now: () => RECORDED_AT,
    });

    expect(submitted).toEqual({
      ok: true,
      application,
      evaluation: {
        id: EVALUATION_ID,
        applicationId: APPLICATION_ID,
        stageId: screening.id,
        actorId: ACTOR_ID,
        recommendation: "yes",
        responses: [
          {
            criterionId: criterion.id,
            score: 4,
            evidence: "Clear communication in screening",
          },
        ],
        supersedesEvaluationId: null,
        recordedAt: RECORDED_AT,
      } satisfies Evaluation,
    });
    expect(submitted.ok && submitted.application.version).toBe(1);
    expect(submitted.ok && submitted.application.status).toBe("active");
    expect(submitted.ok && submitted.application.currentStageId).toBe(
      screening.id,
    );
  });

  it("rejects incomplete responses, invalid scores/evidence/Recommendation, and stale version", () => {
    const job = openJobWithRubric();
    const application = activeApplication(job);
    const screening = sortedStages(job)[0];
    if (screening === undefined) {
      throw new Error("expected screening stage");
    }
    const criteria = criteriaForStage(job, screening.id);
    const criterion = criteria[0];
    if (criterion === undefined) {
      throw new Error("expected criterion");
    }
    const base = {
      application,
      expectedVersion: 1,
      stageCriteria: criteria,
      recommendation: "yes" as const,
      actorId: ACTOR_ID,
      createId: () => EVALUATION_ID,
      now: () => RECORDED_AT,
    };

    expect(
      submitEvaluation({
        ...base,
        responses: [],
      }),
    ).toEqual({ ok: false, code: "incomplete_responses" });

    expect(
      submitEvaluation({
        ...base,
        responses: [
          {
            criterionId: criterion.id,
            score: 4,
            evidence: "ok",
          },
          {
            criterionId: criterion.id,
            score: 3,
            evidence: "dup",
          },
        ],
      }),
    ).toEqual({ ok: false, code: "incomplete_responses" });

    expect(
      submitEvaluation({
        ...base,
        responses: [
          {
            criterionId: "99999999-9999-4999-8999-999999999999",
            score: 4,
            evidence: "foreign",
          },
        ],
      }),
    ).toEqual({ ok: false, code: "incomplete_responses" });

    expect(
      submitEvaluation({
        ...base,
        responses: [
          {
            criterionId: criterion.id,
            score: 0,
            evidence: "out of range",
          },
        ],
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      submitEvaluation({
        ...base,
        responses: [
          {
            criterionId: criterion.id,
            score: 3.5,
            evidence: "not integer",
          },
        ],
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      submitEvaluation({
        ...base,
        responses: [
          {
            criterionId: criterion.id,
            score: 3,
            evidence: "   ",
          },
        ],
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      submitEvaluation({
        ...base,
        recommendation: "maybe" as "yes",
        responses: [
          {
            criterionId: criterion.id,
            score: 3,
            evidence: "ok",
          },
        ],
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      submitEvaluation({
        ...base,
        expectedVersion: 99,
        responses: [
          {
            criterionId: criterion.id,
            score: 3,
            evidence: "ok",
          },
        ],
      }),
    ).toEqual({ ok: false, code: "version_conflict" });
  });

  it("supersedes a prior Evaluation by the same Actor for the same Application and Stage", () => {
    const job = openJobWithRubric();
    const application = activeApplication(job);
    const screening = sortedStages(job)[0];
    if (screening === undefined) {
      throw new Error("expected screening stage");
    }
    const criteria = criteriaForStage(job, screening.id);
    const criterion = criteria[0];
    if (criterion === undefined) {
      throw new Error("expected criterion");
    }

    const original = submitEvaluation({
      application,
      expectedVersion: 1,
      stageCriteria: criteria,
      recommendation: "no",
      responses: [
        {
          criterionId: criterion.id,
          score: 2,
          evidence: "Initial concerns",
        },
      ],
      actorId: ACTOR_ID,
      createId: () => EVALUATION_ID,
      now: () => RECORDED_AT,
    });
    if (!original.ok) {
      throw new Error("expected original evaluation");
    }

    const corrected = submitEvaluation({
      application,
      expectedVersion: 1,
      stageCriteria: criteria,
      recommendation: "yes",
      responses: [
        {
          criterionId: criterion.id,
          score: 5,
          evidence: "Concerns resolved after follow-up",
        },
      ],
      actorId: ACTOR_ID,
      supersedes: original.evaluation,
      createId: () => SUPERSEDING_ID,
      now: () => RECORDED_AT,
    });

    expect(corrected).toEqual({
      ok: true,
      application,
      evaluation: {
        id: SUPERSEDING_ID,
        applicationId: APPLICATION_ID,
        stageId: screening.id,
        actorId: ACTOR_ID,
        recommendation: "yes",
        responses: [
          {
            criterionId: criterion.id,
            score: 5,
            evidence: "Concerns resolved after follow-up",
          },
        ],
        supersedesEvaluationId: EVALUATION_ID,
        recordedAt: RECORDED_AT,
      } satisfies Evaluation,
    });

    expect(
      submitEvaluation({
        application,
        expectedVersion: 1,
        stageCriteria: criteria,
        recommendation: "yes",
        responses: [
          {
            criterionId: criterion.id,
            score: 4,
            evidence: "Other actor cannot supersede",
          },
        ],
        actorId: OTHER_ACTOR_ID,
        supersedes: original.evaluation,
        createId: () => SUPERSEDING_ID,
        now: () => RECORDED_AT,
      }),
    ).toEqual({ ok: false, code: "supersede_forbidden" });

    expect(
      submitEvaluation({
        application,
        expectedVersion: 1,
        stageCriteria: criteria,
        recommendation: "yes",
        responses: [
          {
            criterionId: criterion.id,
            score: 4,
            evidence: "Already superseded",
          },
        ],
        actorId: ACTOR_ID,
        supersedes: original.evaluation,
        predecessorAlreadySuperseded: true,
        createId: () => SUPERSEDING_ID,
        now: () => RECORDED_AT,
      }),
    ).toEqual({ ok: false, code: "supersede_conflict" });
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

function criteriaForStage(job: Job, stageId: string) {
  return [...job.criteria]
    .filter((criterion) => criterion.stageId === stageId)
    .sort((left, right) => left.position - right.position);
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
