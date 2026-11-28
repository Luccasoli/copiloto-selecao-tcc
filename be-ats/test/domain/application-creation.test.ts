import { describe, expect, it } from "vitest";

import {
  createApplication,
  type Application,
  type ApplicationDecision,
} from "../../src/domain/applications/application.js";
import {
  createDraftJob,
  openJob,
  reconfigureEvaluationRubric,
  withMandatoryJobSectionsComplete,
  type Job,
} from "../../src/domain/jobs/job.js";

const FIXED_NOW = new Date("2026-07-18T13:00:00.000Z");
const LATER = new Date("2026-07-18T14:00:00.000Z");
const APPLICATION_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DECISION_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const CANDIDATE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ACTOR_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

describe("Application creation [ATS-DOM-008][ATS-DOM-010][ATS-DOM-011]", () => {
  it("creates an active Application at the first Stage without a Stage Transition and freezes an unfrozen Job", () => {
    const job = openJobWithRubric();
    const freeText = job.screeningQuestions[0];
    if (freeText === undefined || freeText.kind !== "free_text") {
      throw new Error("expected free_text Screening Question");
    }

    const created = createApplication({
      candidateId: CANDIDATE_ID,
      job,
      resumeSnapshot: "Ada's resume",
      screeningAnswers: [{ questionId: freeText.id, text: "Yes, available" }],
      hasExistingApplication: false,
      actorId: ACTOR_ID,
      createId: () => APPLICATION_ID,
      now: () => LATER,
    });

    const firstStage = job.stages[0];
    if (firstStage === undefined) {
      throw new Error("expected first stage");
    }

    expect(created).toEqual({
      ok: true,
      application: {
        id: APPLICATION_ID,
        candidateId: CANDIDATE_ID,
        jobId: job.id,
        resumeSnapshot: "Ada's resume",
        status: "active",
        currentStageId: firstStage.id,
        screeningAnswers: [
          {
            questionId: freeText.id,
            prompt: freeText.prompt,
            text: "Yes, available",
          },
        ],
        version: 1,
        createdAt: LATER,
        updatedAt: LATER,
      } satisfies Application,
      decision: null,
      job: {
        ...job,
        version: job.version + 1,
        updatedAt: LATER,
        configurationFrozenAt: LATER,
      },
    });
  });

  it("persists free-text and single-choice answers when the set matches the Job Candidate Form", () => {
    const optionYes = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
    const optionNo = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
    const freeTextId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
    const choiceId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
    const job: Job = {
      ...openJobWithRubric(),
      screeningQuestions: [
        {
          id: freeTextId,
          prompt: "Why this role?",
          position: 0,
          kind: "free_text",
        },
        {
          id: choiceId,
          prompt: "Authorized to work?",
          position: 1,
          kind: "single_choice",
          options: [
            { id: optionYes, label: "Yes" },
            { id: optionNo, label: "No" },
          ],
          eliminatory: false,
          passingOptionIds: [],
        },
      ],
    };

    const created = createApplication({
      candidateId: CANDIDATE_ID,
      job,
      resumeSnapshot: "resume",
      screeningAnswers: [
        { questionId: freeTextId, text: "  Growth opportunity  " },
        { questionId: choiceId, optionId: optionYes },
      ],
      hasExistingApplication: false,
      actorId: ACTOR_ID,
      createId: () => APPLICATION_ID,
      now: () => LATER,
    });

    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }
    expect(created.application.status).toBe("active");
    expect(created.decision).toBeNull();
    expect(created.application.screeningAnswers).toEqual([
      {
        questionId: freeTextId,
        prompt: "Why this role?",
        text: "Growth opportunity",
      },
      {
        questionId: choiceId,
        prompt: "Authorized to work?",
        optionId: optionYes,
        optionLabel: "Yes",
      },
    ]);
  });

  it("creates a rejected Application with screening_knockout Decision when an eliminatory answer fails", () => {
    const optionYes = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
    const optionNo = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
    const freeTextId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
    const choiceId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
    const job: Job = {
      ...openJobWithRubric(),
      screeningQuestions: [
        {
          id: freeTextId,
          prompt: "Why this role?",
          position: 0,
          kind: "free_text",
        },
        {
          id: choiceId,
          prompt: "Authorized to work?",
          position: 1,
          kind: "single_choice",
          options: [
            { id: optionYes, label: "Yes" },
            { id: optionNo, label: "No" },
          ],
          eliminatory: true,
          passingOptionIds: [optionYes],
        },
      ],
    };

    const ids = [APPLICATION_ID, DECISION_ID];
    let next = 0;
    const created = createApplication({
      candidateId: CANDIDATE_ID,
      job,
      resumeSnapshot: "resume",
      screeningAnswers: [
        { questionId: freeTextId, text: "Growth" },
        { questionId: choiceId, optionId: optionNo },
      ],
      hasExistingApplication: false,
      actorId: ACTOR_ID,
      createId: () => {
        const id = ids[next];
        if (id === undefined) {
          throw new Error("exhausted deterministic ids");
        }
        next += 1;
        return id;
      },
      now: () => LATER,
    });

    const firstStage = job.stages[0];
    if (firstStage === undefined) {
      throw new Error("expected first stage");
    }

    expect(created).toEqual({
      ok: true,
      application: {
        id: APPLICATION_ID,
        candidateId: CANDIDATE_ID,
        jobId: job.id,
        resumeSnapshot: "resume",
        status: "rejected",
        currentStageId: firstStage.id,
        screeningAnswers: [
          {
            questionId: freeTextId,
            prompt: "Why this role?",
            text: "Growth",
          },
          {
            questionId: choiceId,
            prompt: "Authorized to work?",
            optionId: optionNo,
            optionLabel: "No",
          },
        ],
        version: 1,
        createdAt: LATER,
        updatedAt: LATER,
      } satisfies Application,
      decision: {
        id: DECISION_ID,
        applicationId: APPLICATION_ID,
        kind: "screening_knockout",
        justification: "Screening knockout: eliminatory answer outside the passing set.",
        actorId: ACTOR_ID,
        occurredAt: LATER,
        citedEvaluationIds: [],
        stageTransitionId: null,
      } satisfies ApplicationDecision,
      job: {
        ...job,
        version: job.version + 1,
        updatedAt: LATER,
        configurationFrozenAt: LATER,
      },
    });
  });

  it("creates an active Application when eliminatory answers pass", () => {
    const optionYes = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
    const optionNo = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
    const choiceId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
    const job: Job = {
      ...openJobWithRubric(),
      screeningQuestions: [
        {
          id: choiceId,
          prompt: "Authorized to work?",
          position: 0,
          kind: "single_choice",
          options: [
            { id: optionYes, label: "Yes" },
            { id: optionNo, label: "No" },
          ],
          eliminatory: true,
          passingOptionIds: [optionYes],
        },
      ],
    };

    const created = createApplication({
      candidateId: CANDIDATE_ID,
      job,
      resumeSnapshot: "resume",
      screeningAnswers: [{ questionId: choiceId, optionId: optionYes }],
      hasExistingApplication: false,
      actorId: ACTOR_ID,
      createId: () => APPLICATION_ID,
      now: () => LATER,
    });

    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }
    expect(created.application.status).toBe("active");
    expect(created.decision).toBeNull();
  });

  it("rejects malformed screening answer sets without creating an Application", () => {
    const optionYes = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
    const optionNo = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
    const freeTextId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
    const choiceId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
    const job: Job = {
      ...openJobWithRubric(),
      screeningQuestions: [
        {
          id: freeTextId,
          prompt: "Why this role?",
          position: 0,
          kind: "free_text",
        },
        {
          id: choiceId,
          prompt: "Authorized to work?",
          position: 1,
          kind: "single_choice",
          options: [
            { id: optionYes, label: "Yes" },
            { id: optionNo, label: "No" },
          ],
          eliminatory: false,
          passingOptionIds: [],
        },
      ],
    };

    const base = {
      candidateId: CANDIDATE_ID,
      job,
      resumeSnapshot: "resume",
      hasExistingApplication: false,
      actorId: ACTOR_ID,
      createId: () => APPLICATION_ID,
      now: () => LATER,
    };

    expect(
      createApplication({
        ...base,
        screeningAnswers: [{ questionId: choiceId, optionId: optionYes }],
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      createApplication({
        ...base,
        screeningAnswers: [
          { questionId: freeTextId, text: "ok" },
          { questionId: choiceId, optionId: optionYes },
          {
            questionId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
            text: "extra",
          },
        ],
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      createApplication({
        ...base,
        screeningAnswers: [
          { questionId: freeTextId, text: "ok" },
          { questionId: freeTextId, text: "dup" },
          { questionId: choiceId, optionId: optionYes },
        ],
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      createApplication({
        ...base,
        screeningAnswers: [
          { questionId: freeTextId, text: "   " },
          { questionId: choiceId, optionId: optionYes },
        ],
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      createApplication({
        ...base,
        screeningAnswers: [
          { questionId: freeTextId, text: "ok" },
          {
            questionId: choiceId,
            optionId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          },
        ],
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      createApplication({
        ...base,
        screeningAnswers: [
          { questionId: freeTextId, optionId: optionYes },
          { questionId: choiceId, text: "not a choice" },
        ],
      }),
    ).toEqual({ ok: false, code: "invalid_input" });
  });

  it("rejects blank Resume Snapshot, closed Job, incomplete rubric and duplicate Candidate–Job", () => {
    const open = openJobWithRubric();
    const freeText = open.screeningQuestions[0];
    if (freeText === undefined || freeText.kind !== "free_text") {
      throw new Error("expected free_text Screening Question");
    }
    const answers = [{ questionId: freeText.id, text: "yes" }];

    expect(
      createApplication({
        candidateId: CANDIDATE_ID,
        job: open,
        resumeSnapshot: "   ",
        screeningAnswers: answers,
        hasExistingApplication: false,
        actorId: ACTOR_ID,
        createId: () => APPLICATION_ID,
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      createApplication({
        candidateId: CANDIDATE_ID,
        job: { ...open, status: "closed" },
        resumeSnapshot: "resume",
        screeningAnswers: answers,
        hasExistingApplication: false,
        actorId: ACTOR_ID,
        createId: () => APPLICATION_ID,
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "job_not_open" });

    expect(
      createApplication({
        candidateId: CANDIDATE_ID,
        job: { ...open, criteria: [] },
        resumeSnapshot: "resume",
        screeningAnswers: answers,
        hasExistingApplication: false,
        actorId: ACTOR_ID,
        createId: () => APPLICATION_ID,
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "incomplete_rubric" });

    expect(
      createApplication({
        candidateId: CANDIDATE_ID,
        job: open,
        resumeSnapshot: "resume",
        screeningAnswers: answers,
        hasExistingApplication: true,
        actorId: ACTOR_ID,
        createId: () => APPLICATION_ID,
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "application_conflict" });
  });

  it("does not re-freeze or bump Job version when configuration is already frozen", () => {
    const base = openJobWithRubric();
    const freeText = base.screeningQuestions[0];
    if (freeText === undefined || freeText.kind !== "free_text") {
      throw new Error("expected free_text Screening Question");
    }
    const frozenAt = new Date("2026-07-18T13:30:00.000Z");
    const job: Job = {
      ...base,
      configurationFrozenAt: frozenAt,
    };

    const created = createApplication({
      candidateId: CANDIDATE_ID,
      job,
      resumeSnapshot: "Another resume",
      screeningAnswers: [{ questionId: freeText.id, text: "yes" }],
      hasExistingApplication: false,
      actorId: ACTOR_ID,
      createId: () => APPLICATION_ID,
      now: () => LATER,
    });

    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }
    expect(created.job).toEqual(job);
    expect(created.application.status).toBe("active");
  });
});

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
