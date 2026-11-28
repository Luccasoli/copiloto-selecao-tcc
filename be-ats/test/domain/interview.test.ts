import { describe, expect, it } from "vitest";

import {
  createApplication,
  type Application,
} from "../../src/domain/applications/application.js";
import {
  recordInterview,
  type InterviewRecord,
} from "../../src/domain/interviews/interview.js";
import {
  createDraftJob,
  openJob,
  withMandatoryJobSectionsComplete,
  type Job,
} from "../../src/domain/jobs/job.js";

const FIXED_NOW = new Date("2026-07-18T13:00:00.000Z");
const RECORDED_AT = new Date("2026-07-18T17:00:00.000Z");
const OCCURRED_AT = new Date("2026-07-18T15:00:00.000Z");
const APPLICATION_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CANDIDATE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ACTOR_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const RECRUITER_PARTICIPANT_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const INTERVIEW_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

describe("Record Interview [ATS-DOM-019][ATS-DOM-020][ATS-DOM-021]", () => {
  it("records an Interview for a process Stage without changing the Application", () => {
    const job = openJobWithDefaults();
    const application = activeApplication(job);
    const interviewStage = sortedStages(job)[1];
    if (interviewStage === undefined) {
      throw new Error("expected interview stage");
    }

    const recorded = recordInterview({
      application,
      expectedVersion: 1,
      stages: job.stages,
      stageId: interviewStage.id,
      summary: "Covered system design and past projects",
      occurredAt: OCCURRED_AT,
      participants: [
        { name: "Ada Candidate", role: "candidate", actorId: null },
        {
          name: "Grace Interviewer",
          role: "interviewer",
          actorId: RECRUITER_PARTICIPANT_ID,
        },
      ],
      knownRecruiterIds: new Set([RECRUITER_PARTICIPANT_ID]),
      actorId: ACTOR_ID,
      createId: () => INTERVIEW_ID,
      now: () => RECORDED_AT,
    });

    expect(recorded).toEqual({
      ok: true,
      application,
      interview: {
        id: INTERVIEW_ID,
        applicationId: APPLICATION_ID,
        stageId: interviewStage.id,
        actorId: ACTOR_ID,
        summary: "Covered system design and past projects",
        occurredAt: OCCURRED_AT,
        recordedAt: RECORDED_AT,
        participants: [
          { name: "Ada Candidate", role: "candidate", actorId: null },
          {
            name: "Grace Interviewer",
            role: "interviewer",
            actorId: RECRUITER_PARTICIPANT_ID,
          },
        ],
      } satisfies InterviewRecord,
    });
    expect(recorded.ok && recorded.application.version).toBe(1);
    expect(recorded.ok && recorded.application.currentStageId).toBe(
      application.currentStageId,
    );
  });

  it("rejects foreign Stage, future occurredAt, invalid participants, blank summary, and stale version", () => {
    const job = openJobWithDefaults();
    const application = activeApplication(job);
    const interviewStage = sortedStages(job)[1];
    if (interviewStage === undefined) {
      throw new Error("expected interview stage");
    }
    const base = {
      application,
      expectedVersion: 1,
      stages: job.stages,
      stageId: interviewStage.id,
      summary: "Useful conversation",
      occurredAt: OCCURRED_AT,
      participants: [
        { name: "Ada Candidate", role: "candidate" as const, actorId: null },
      ],
      knownRecruiterIds: new Set<string>(),
      actorId: ACTOR_ID,
      createId: () => INTERVIEW_ID,
      now: () => RECORDED_AT,
    };

    expect(
      recordInterview({
        ...base,
        stageId: "99999999-9999-4999-8999-999999999999",
      }),
    ).toEqual({ ok: false, code: "stage_not_in_process" });

    expect(
      recordInterview({
        ...base,
        occurredAt: new Date("2026-07-18T18:00:00.000Z"),
      }),
    ).toEqual({ ok: false, code: "future_occurred_at" });

    expect(
      recordInterview({
        ...base,
        summary: "   ",
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      recordInterview({
        ...base,
        participants: [],
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      recordInterview({
        ...base,
        participants: [{ name: "  ", role: "candidate", actorId: null }],
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      recordInterview({
        ...base,
        participants: [
          {
            name: "Someone",
            role: "observer" as "candidate",
            actorId: null,
          },
        ],
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      recordInterview({
        ...base,
        participants: [
          {
            name: "Unknown Recruiter",
            role: "interviewer",
            actorId: RECRUITER_PARTICIPANT_ID,
          },
        ],
      }),
    ).toEqual({ ok: false, code: "unknown_participant_actor" });

    expect(
      recordInterview({
        ...base,
        expectedVersion: 99,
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

function openJobWithDefaults(): Job {
  const ids = [
    "11111111-1111-4111-8111-111111111111",
    "22222222-2222-4222-8222-222222222222",
    "33333333-3333-4333-8333-333333333333",
    "44444444-4444-4444-8444-444444444444",
    "55555555-5555-4555-8555-555555555555",
    "66666666-6666-4666-8666-666666666666",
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

  const opened = openJob({
    job,
    expectedVersion: job.version,
    now: () => FIXED_NOW,
  });
  if (!opened.ok) {
    throw new Error("expected open job");
  }
  return opened.job;
}
