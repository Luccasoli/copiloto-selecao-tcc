import { describe, expect, it } from "vitest";

import {
  createApplication,
  hireApplication,
  rejectApplication,
  reopenApplication,
  withdrawApplication,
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
const DECISION_AT = new Date("2026-07-18T16:00:00.000Z");
const APPLICATION_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CANDIDATE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ACTOR_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const DECISION_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

describe("Conclude and reopen Application [ATS-DOM-012][ATS-DOM-014][ATS-DOM-015]", () => {
  it("hires, rejects, or withdraws an active Application from any Stage with a Decision", () => {
    const job = openJobWithRubric();
    const application = activeApplication(job);
    const offer = sortedStages(job)[2];
    if (offer === undefined) {
      throw new Error("expected offer stage");
    }
    const atOffer: Application = {
      ...application,
      currentStageId: offer.id,
    };

    const hired = hireApplication({
      application: atOffer,
      justification: "Strong fit",
      expectedVersion: 1,
      actorId: ACTOR_ID,
      citedEvaluationIds: ["99999999-9999-4999-8999-999999999999"],
      createId: () => DECISION_ID,
      now: () => DECISION_AT,
    });

    expect(hired).toEqual({
      ok: true,
      application: {
        ...atOffer,
        status: "hired",
        version: 2,
        updatedAt: DECISION_AT,
      } satisfies Application,
      decision: {
        id: DECISION_ID,
        applicationId: APPLICATION_ID,
        kind: "hire",
        justification: "Strong fit",
        actorId: ACTOR_ID,
        occurredAt: DECISION_AT,
        citedEvaluationIds: ["99999999-9999-4999-8999-999999999999"],
        stageTransitionId: null,
      },
    });

    const rejected = rejectApplication({
      application,
      justification: "Not a fit",
      expectedVersion: 1,
      actorId: ACTOR_ID,
      citedEvaluationIds: [],
      createId: () => DECISION_ID,
      now: () => DECISION_AT,
    });
    expect(rejected).toMatchObject({
      ok: true,
      application: { status: "rejected", version: 2 },
      decision: { kind: "reject", justification: "Not a fit" },
    });

    const withdrawn = withdrawApplication({
      application,
      justification: undefined,
      expectedVersion: 1,
      actorId: ACTOR_ID,
      citedEvaluationIds: [],
      createId: () => DECISION_ID,
      now: () => DECISION_AT,
    });
    expect(withdrawn).toEqual({
      ok: true,
      application: {
        ...application,
        status: "withdrawn",
        version: 2,
        updatedAt: DECISION_AT,
      },
      decision: {
        id: DECISION_ID,
        applicationId: APPLICATION_ID,
        kind: "withdraw",
        justification: "",
        actorId: ACTOR_ID,
        occurredAt: DECISION_AT,
        citedEvaluationIds: [],
        stageTransitionId: null,
      },
    });
  });

  it("reopens any terminal Application as active at the same Stage", () => {
    const job = openJobWithRubric();
    const application = activeApplication(job);
    const interview = sortedStages(job)[1];
    if (interview === undefined) {
      throw new Error("expected interview stage");
    }

    for (const status of ["hired", "rejected", "withdrawn"] as const) {
      const terminal: Application = {
        ...application,
        status,
        currentStageId: interview.id,
        version: 3,
      };

      const reopened = reopenApplication({
        application: terminal,
        justification: "Reconsider",
        expectedVersion: 3,
        actorId: ACTOR_ID,
        citedEvaluationIds: [],
        createId: () => DECISION_ID,
        now: () => DECISION_AT,
      });

      expect(reopened).toEqual({
        ok: true,
        application: {
          ...terminal,
          status: "active",
          currentStageId: interview.id,
          version: 4,
          updatedAt: DECISION_AT,
        },
        decision: {
          id: DECISION_ID,
          applicationId: APPLICATION_ID,
          kind: "reopen",
          justification: "Reconsider",
          actorId: ACTOR_ID,
          occurredAt: DECISION_AT,
          citedEvaluationIds: [],
          stageTransitionId: null,
        },
      });
    }
  });

  it("rejects incompatible transitions, blank required justification, and version conflict", () => {
    const job = openJobWithRubric();
    const application = activeApplication(job);
    const hired: Application = { ...application, status: "hired" };

    expect(
      hireApplication({
        application: hired,
        justification: "Again",
        expectedVersion: 1,
        actorId: ACTOR_ID,
        citedEvaluationIds: [],
        createId: () => DECISION_ID,
        now: () => DECISION_AT,
      }),
    ).toEqual({ ok: false, code: "invalid_status_transition" });

    expect(
      rejectApplication({
        application: hired,
        justification: "Again",
        expectedVersion: 1,
        actorId: ACTOR_ID,
        citedEvaluationIds: [],
        createId: () => DECISION_ID,
        now: () => DECISION_AT,
      }),
    ).toEqual({ ok: false, code: "invalid_status_transition" });

    expect(
      reopenApplication({
        application,
        justification: "Still active",
        expectedVersion: 1,
        actorId: ACTOR_ID,
        citedEvaluationIds: [],
        createId: () => DECISION_ID,
        now: () => DECISION_AT,
      }),
    ).toEqual({ ok: false, code: "invalid_status_transition" });

    expect(
      hireApplication({
        application,
        justification: "   ",
        expectedVersion: 1,
        actorId: ACTOR_ID,
        citedEvaluationIds: [],
        createId: () => DECISION_ID,
        now: () => DECISION_AT,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      hireApplication({
        application,
        justification: "Stale",
        expectedVersion: 99,
        actorId: ACTOR_ID,
        citedEvaluationIds: [],
        createId: () => DECISION_ID,
        now: () => DECISION_AT,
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
