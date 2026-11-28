import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import {
  isInterviewRepresentation,
  isJobRepresentation,
  isApplicationRepresentation,
  type AtsApplication,
} from "../../src/application/ats-application.js";
import type {
  ApplicationRepresentation,
  InterviewRepresentation,
  JobRepresentation,
} from "../../src/application/contracts/commands.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import type { TransactionManager } from "../../src/application/persistence/unit-of-work.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";
import { completeStoredDraftJob } from "../support/complete-job.js";
import { screeningAnswersForQuestions } from "../support/screening-answers.js";

interface InterviewHarness {
  application: AtsApplication;
  transactions: TransactionManager;
  provisionActor(input: ProvisionActorInput): Promise<Actor>;
  countAuditEntries(): Promise<number>;
  findAuditEntry(operationId: string): Promise<{
    operationName: string;
    result: "succeeded" | "rejected";
    actorId: string;
  } | null>;
  findAuditPayload(operationId: string): Promise<unknown>;
  countInterviews(applicationId: string): Promise<number>;
}

const RECORDED_AT = new Date("2026-07-18T17:00:00.000Z");
const OCCURRED_AT = new Date("2026-07-18T15:00:00.000Z");
const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function fingerprintFor(payload: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

function asJob(value: unknown): JobRepresentation {
  if (!isJobRepresentation(value as JobRepresentation)) {
    throw new Error("expected JobRepresentation");
  }
  return value as JobRepresentation;
}

function asApplication(value: unknown): ApplicationRepresentation {
  if (!isApplicationRepresentation(value as ApplicationRepresentation)) {
    throw new Error("expected ApplicationRepresentation");
  }
  return value as ApplicationRepresentation;
}

function asInterview(value: unknown): InterviewRepresentation {
  if (!isInterviewRepresentation(value as InterviewRepresentation)) {
    throw new Error("expected InterviewRepresentation");
  }
  return value as InterviewRepresentation;
}

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: InterviewHarness;
      cleanup: () => Promise<void>;
    }> =>
      Promise.resolve({
        harness: createMemoryAtsHarness(options ?? {}),
        cleanup: () => Promise.resolve(),
      }),
  },
  {
    name: "postgres",
    create: async (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: InterviewHarness;
      cleanup: () => Promise<void>;
    }> => {
      if (testDatabaseUrl === undefined) {
        throw new Error("TEST_DATABASE_URL is required for postgres suite");
      }

      const isolated = await createIsolatedPostgres(testDatabaseUrl);
      return {
        harness: createPostgresAtsHarness(isolated.database, options ?? {}),
        cleanup: () => isolated.cleanup(),
      };
    },
  },
])("Record Interview contract ($name)", ({ name, create }) => {
  const run = name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("records an Interview with audit and idempotent replay without bumping Application version", async () => {
    const { harness, cleanup } = await create({ now: () => RECORDED_AT });
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const interviewer = await harness.provisionActor({
        type: "recruiter",
        displayName: "Grace Interviewer",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const prepared = await prepareActiveApplication(
        harness,
        recruiter,
      );

      const command = {
        type: "recordInterview" as const,
        applicationId: prepared.application.id,
        expectedVersion: prepared.application.version,
        stageId: prepared.interviewStageId,
        summary: "Covered system design depth",
        occurredAt: OCCURRED_AT.toISOString(),
        participants: [
          { name: "Ada Candidate", role: "candidate" as const },
          {
            name: "Grace Interviewer",
            role: "interviewer" as const,
            actorId: interviewer.id,
          },
        ],
      };
      const idempotency = {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor(command),
      };

      const recorded = await harness.application.execute(command, {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency,
      });

      expect(recorded.outcome).toBe("succeeded");
      if (recorded.outcome !== "succeeded") {
        throw new Error("expected record");
      }

      const value = asInterview(recorded.value);
      expect(value).toMatchObject({
        applicationId: prepared.application.id,
        stageId: prepared.interviewStageId,
        actorId: recruiter.id,
        summary: "Covered system design depth",
        occurredAt: OCCURRED_AT.toISOString(),
        recordedAt: RECORDED_AT.toISOString(),
        participants: [
          { name: "Ada Candidate", role: "candidate", actorId: null },
          {
            name: "Grace Interviewer",
            role: "interviewer",
            actorId: interviewer.id,
          },
        ],
        application: {
          id: prepared.application.id,
          version: 1,
          status: "active",
          currentStageId: prepared.screeningStageId,
        },
      });
      expect(await harness.countInterviews(prepared.application.id)).toBe(1);

      const audit = await harness.findAuditEntry(recorded.operationId);
      expect(audit).toMatchObject({
        operationName: "recordInterview",
        result: "succeeded",
        actorId: recruiter.id,
      });
      const payload = await harness.findAuditPayload(recorded.operationId);
      expect(payload).toMatchObject({
        schemaName: "recordInterview",
        interviewId: value.id,
        stageId: prepared.interviewStageId,
        participantCount: 2,
        applicationVersion: 1,
      });
      expect(JSON.stringify(payload)).not.toContain("Covered system design");
      expect(JSON.stringify(payload)).not.toContain("Ada Candidate");

      const auditCount = await harness.countAuditEntries();
      const replay = await harness.application.execute(command, {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency,
      });
      expect(replay.outcome).toBe("replayed");
      if (replay.outcome !== "replayed") {
        throw new Error("expected replay");
      }
      expect(asInterview(replay.value).id).toBe(value.id);
      expect(await harness.countAuditEntries()).toBe(auditCount);
      expect(await harness.countInterviews(prepared.application.id)).toBe(1);
    } finally {
      await cleanup();
    }
  });

  run("rejects foreign Stage, future occurredAt, invalid participants, and stale version", async () => {
    const { harness, cleanup } = await create({ now: () => RECORDED_AT });
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const prepared = await prepareActiveApplication(
        harness,
        recruiter,
      );

      const foreignStage = await harness.application.execute(
        {
          type: "recordInterview",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          stageId: "99999999-9999-4999-8999-999999999999",
          summary: "Foreign stage",
          occurredAt: OCCURRED_AT.toISOString(),
          participants: [{ name: "Ada Candidate", role: "candidate" }],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ case: "foreign" }),
          },
        },
      );
      expect(foreignStage).toMatchObject({
        outcome: "rejected",
        code: "stage_not_in_process",
      });

      const future = await harness.application.execute(
        {
          type: "recordInterview",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          stageId: prepared.interviewStageId,
          summary: "Future occurrence",
          occurredAt: new Date("2026-07-18T18:00:00.000Z").toISOString(),
          participants: [{ name: "Ada Candidate", role: "candidate" }],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ case: "future" }),
          },
        },
      );
      expect(future).toMatchObject({
        outcome: "rejected",
        code: "future_occurred_at",
      });

      const unknownActor = await harness.application.execute(
        {
          type: "recordInterview",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          stageId: prepared.interviewStageId,
          summary: "Unknown participant actor",
          occurredAt: OCCURRED_AT.toISOString(),
          participants: [
            {
              name: "Ghost",
              role: "interviewer",
              actorId: "99999999-9999-4999-8999-999999999999",
            },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ case: "unknown-actor" }),
          },
        },
      );
      expect(unknownActor).toMatchObject({
        outcome: "rejected",
        code: "unknown_participant_actor",
      });

      const blankName = await harness.application.execute(
        {
          type: "recordInterview",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          stageId: prepared.interviewStageId,
          summary: "Blank participant name",
          occurredAt: OCCURRED_AT.toISOString(),
          participants: [{ name: "   ", role: "candidate" }],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ case: "blank-name" }),
          },
        },
      );
      expect(blankName).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const moved = await harness.application.execute(
        {
          type: "moveApplication",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          stageId: prepared.interviewStageId,
          justification: "Ready for interview",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ move: prepared.application.id }),
          },
        },
      );
      expect(moved.outcome).toBe("succeeded");

      const stale = await harness.application.execute(
        {
          type: "recordInterview",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          stageId: prepared.interviewStageId,
          summary: "Stale version",
          occurredAt: OCCURRED_AT.toISOString(),
          participants: [{ name: "Ada Candidate", role: "candidate" }],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ case: "stale" }),
          },
        },
      );
      expect(stale).toMatchObject({
        outcome: "rejected",
        code: "version_conflict",
      });
      expect(await harness.countInterviews(prepared.application.id)).toBe(0);
    } finally {
      await cleanup();
    }
  });
});

async function prepareActiveApplication(
  harness: { application: AtsApplication; transactions: TransactionManager },
  recruiter: Actor,
): Promise<{
  application: ApplicationRepresentation;
  screeningStageId: string;
  interviewStageId: string;
}> {
  const createdJob = await harness.application.execute(
    {
      type: "createJob",
      title: "Staff Engineer",
    },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ job: randomUUID() }),
      },
    },
  );
  expect(createdJob.outcome).toBe("succeeded");
  if (createdJob.outcome !== "succeeded") {
    throw new Error("expected job");
  }
  const job = asJob(createdJob.value);
  const stages = [...job.hiringProcess.stages].sort(
    (left, right) => left.position - right.position,
  );
  const screening = stages[0];
  const interview = stages[1];
  const offer = stages[2];
  if (
    screening === undefined ||
    interview === undefined ||
    offer === undefined
  ) {
    throw new Error("expected three stages");
  }

  const rubric = await harness.application.execute(
    {
      type: "reconfigureEvaluationRubric",
      jobId: job.id,
      expectedVersion: job.version,
      stages: stages.map((stage) => ({
        stageId: stage.id,
        criteria: [
          {
            name: `Criterion for ${stage.name}`,
            description: `Evaluate ${stage.name}`,
          },
        ],
      })),
    },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ rubric: job.id }),
      },
    },
  );
  expect(rubric.outcome).toBe("succeeded");
  if (rubric.outcome !== "succeeded") {
    throw new Error("expected rubric");
  }
  const jobWithRubric = asJob(rubric.value);

  await completeStoredDraftJob({
    transactions: harness.transactions,
    jobId: jobWithRubric.id,
  });

  const opened = await harness.application.execute(
    {
      type: "openJob",
      jobId: jobWithRubric.id,
      expectedVersion: jobWithRubric.version,
    },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ open: jobWithRubric.id }),
      },
    },
  );
  expect(opened.outcome).toBe("succeeded");
  if (opened.outcome !== "succeeded") {
    throw new Error("expected open");
  }
  const openJob = asJob(opened.value);

  const candidate = await harness.application.execute(
    {
      type: "createCandidate",
      name: "Ada Candidate",
      email: `ada-${randomUUID()}@example.com`,
    },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ candidate: randomUUID() }),
      },
    },
  );
  expect(candidate.outcome).toBe("succeeded");
  if (candidate.outcome !== "succeeded") {
    throw new Error("expected candidate");
  }

  const createdApplication = await harness.application.execute(
    {
      type: "createApplication",
      candidateId: candidate.value.id,
      jobId: openJob.id,
      resumeSnapshot: "Ada resume",
      screeningAnswers: screeningAnswersForQuestions(openJob.screeningQuestions),
    },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ application: randomUUID() }),
      },
    },
  );
  expect(createdApplication.outcome).toBe("succeeded");
  if (createdApplication.outcome !== "succeeded") {
    throw new Error("expected application");
  }

  return {
    application: asApplication(createdApplication.value),
    screeningStageId: screening.id,
    interviewStageId: interview.id,
  };
}
