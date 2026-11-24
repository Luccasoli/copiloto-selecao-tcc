import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import {
  isApplicationNoteRepresentation,
  isJobRepresentation,
  isApplicationRepresentation,
  type AtsApplication,
} from "../../src/application/ats-application.js";
import type {
  ApplicationNoteRepresentation,
  ApplicationRepresentation,
  JobRepresentation,
} from "../../src/application/contracts/commands.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import type { TransactionManager } from "../../src/application/persistence/unit-of-work.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";
import { completeStoredDraftJob } from "../support/complete-job.js";
import { screeningAnswersForQuestions } from "../support/screening-answers.js";

interface NoteHarness {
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
  countApplicationNotes(applicationId: string): Promise<number>;
}

const RECORDED_AT = new Date("2026-07-18T17:00:00.000Z");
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

function asNote(value: unknown): ApplicationNoteRepresentation {
  if (!isApplicationNoteRepresentation(value as ApplicationNoteRepresentation)) {
    throw new Error("expected ApplicationNoteRepresentation");
  }
  return value as ApplicationNoteRepresentation;
}

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: NoteHarness;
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
      harness: NoteHarness;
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
])("Add Application Note contract ($name)", ({ name, create }) => {
  const run = name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("adds a note with audit and idempotent replay without bumping Application version", async () => {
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

      const command = {
        type: "addApplicationNote" as const,
        applicationId: prepared.application.id,
        expectedVersion: prepared.application.version,
        stageId: prepared.interviewStageId,
        text: "Candidate prefers remote onboarding",
      };
      const idempotency = {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor(command),
      };

      const added = await harness.application.execute(command, {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency,
      });

      expect(added.outcome).toBe("succeeded");
      if (added.outcome !== "succeeded") {
        throw new Error("expected note");
      }

      const value = asNote(added.value);
      expect(value).toMatchObject({
        applicationId: prepared.application.id,
        stageId: prepared.interviewStageId,
        actorId: recruiter.id,
        text: "Candidate prefers remote onboarding",
        recordedAt: RECORDED_AT.toISOString(),
        application: {
          id: prepared.application.id,
          version: 1,
          status: "active",
          currentStageId: prepared.screeningStageId,
        },
      });
      expect(await harness.countApplicationNotes(prepared.application.id)).toBe(
        1,
      );

      const audit = await harness.findAuditEntry(added.operationId);
      expect(audit).toMatchObject({
        operationName: "addApplicationNote",
        result: "succeeded",
        actorId: recruiter.id,
      });
      const payload = await harness.findAuditPayload(added.operationId);
      expect(payload).toMatchObject({
        schemaName: "addApplicationNote",
        noteId: value.id,
        stageId: prepared.interviewStageId,
        applicationVersion: 1,
      });
      expect(JSON.stringify(payload)).not.toContain(
        "Candidate prefers remote onboarding",
      );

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
      expect(asNote(replay.value).id).toBe(value.id);
      expect(await harness.countAuditEntries()).toBe(auditCount);
      expect(await harness.countApplicationNotes(prepared.application.id)).toBe(
        1,
      );

      const withoutStage = await harness.application.execute(
        {
          type: "addApplicationNote",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          text: "General shared context",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ note: "no-stage" }),
          },
        },
      );
      expect(withoutStage.outcome).toBe("succeeded");
      if (withoutStage.outcome !== "succeeded") {
        throw new Error("expected note without stage");
      }
      expect(asNote(withoutStage.value).stageId).toBeNull();
      expect(await harness.countApplicationNotes(prepared.application.id)).toBe(
        2,
      );
    } finally {
      await cleanup();
    }
  });

  run("rejects blank text, Stage from another Job, unauthorized automation, and stale version", async () => {
    const { harness, cleanup } = await create({ now: () => RECORDED_AT });
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const automation = await harness.provisionActor({
        type: "automation",
        displayName: "Limited Bot",
        active: true,
        token: `token-${randomUUID()}`,
        allowedOperations: ["createJob"],
      });
      const prepared = await prepareActiveApplication(
        harness,
        recruiter,
      );
      const otherJob = await prepareActiveApplication(
        harness,
        recruiter,
      );

      const blank = await harness.application.execute(
        {
          type: "addApplicationNote",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          stageId: prepared.interviewStageId,
          text: "   ",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ case: "blank" }),
          },
        },
      );
      expect(blank).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const foreignStage = await harness.application.execute(
        {
          type: "addApplicationNote",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          stageId: otherJob.interviewStageId,
          text: "Stage from another Job",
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

      const unauthorized = await harness.application.execute(
        {
          type: "addApplicationNote",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          text: "Not allowed",
        },
        {
          actor: automation,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ case: "unauthorized" }),
          },
        },
      );
      expect(unauthorized).toMatchObject({
        outcome: "rejected",
        code: "operation_not_allowed",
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
          type: "addApplicationNote",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          stageId: prepared.interviewStageId,
          text: "Stale version",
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
      expect(await harness.countApplicationNotes(prepared.application.id)).toBe(
        0,
      );
    } finally {
      await cleanup();
    }
  });

  run("rolls back note and audit when persistence fails mid-command", async () => {
    let phase: "setup" | "note" | "fail" = "setup";
    const { harness, cleanup } = await create({
      now: () => RECORDED_AT,
      createId: () => {
        if (phase === "fail") {
          throw new Error("forced persistence failure");
        }
        if (phase === "note") {
          phase = "fail";
          return randomUUID();
        }
        return randomUUID();
      },
    });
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
      const auditsAfterSetup = await harness.countAuditEntries();
      phase = "note";

      await expect(
        harness.application.execute(
          {
            type: "addApplicationNote",
            applicationId: prepared.application.id,
            expectedVersion: 1,
            stageId: prepared.interviewStageId,
            text: "Must not persist",
          },
          {
            actor: recruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor({ case: "rollback" }),
            },
          },
        ),
      ).rejects.toThrow("forced persistence failure");

      expect(await harness.countApplicationNotes(prepared.application.id)).toBe(
        0,
      );
      expect(await harness.countAuditEntries()).toBe(auditsAfterSetup);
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
