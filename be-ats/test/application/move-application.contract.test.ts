import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import {
  isApplicationRepresentation,
  isJobRepresentation,
  isMoveApplicationRepresentation,
  type AtsApplication,
} from "../../src/application/ats-application.js";
import type {
  ApplicationRepresentation,
  JobRepresentation,
  MoveApplicationRepresentation,
} from "../../src/application/contracts/commands.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import type { TransactionManager } from "../../src/application/persistence/unit-of-work.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";
import { completeStoredDraftJob } from "../support/complete-job.js";
import { screeningAnswersForQuestions } from "../support/screening-answers.js";

interface MoveHarness {
  application: AtsApplication;
  transactions: TransactionManager;
  provisionActor(input: ProvisionActorInput): Promise<Actor>;
  countAuditEntries(): Promise<number>;
  findAuditEntry(operationId: string): Promise<{
    operationName: string;
    result: "succeeded" | "rejected";
    actorId: string;
    resourceIds: string[];
  } | null>;
  findAuditPayload(operationId: string): Promise<unknown>;
  seedEvaluation(input: {
    evaluationId: string;
    applicationId: string;
    actorId: string;
  }): Promise<void>;
  setApplicationStatus(
    applicationId: string,
    status: "active" | "hired" | "rejected" | "withdrawn",
  ): Promise<void>;
  countStageTransitions(applicationId: string): Promise<number>;
  countApplicationDecisions(applicationId: string): Promise<number>;
}

const FIXED_NOW = new Date("2026-07-18T13:00:00.000Z");
const MOVE_AT = new Date("2026-07-18T15:00:00.000Z");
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

function asMove(value: unknown): MoveApplicationRepresentation {
  if (!isMoveApplicationRepresentation(value as MoveApplicationRepresentation)) {
    throw new Error("expected MoveApplicationRepresentation");
  }
  return value as MoveApplicationRepresentation;
}

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: MoveHarness;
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
      harness: MoveHarness;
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
])("MoveApplication contract ($name)", ({ name, create }) => {
  const run = name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("moves an active Application and records Transition, Decision, audit, and idempotent replay", async () => {
    const { harness, cleanup } = await create({
      now: () => MOVE_AT,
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
      const evaluationId = randomUUID();
      await harness.seedEvaluation({
        evaluationId,
        applicationId: prepared.application.id,
        actorId: recruiter.id,
      });

      const command = {
        type: "moveApplication" as const,
        applicationId: prepared.application.id,
        expectedVersion: prepared.application.version,
        stageId: prepared.interviewStageId,
        justification: "Ready for interview",
        citedEvaluationIds: [evaluationId],
      };
      const idempotency = {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor(command),
      };

      const moved = await harness.application.execute(command, {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency,
      });

      expect(moved.outcome).toBe("succeeded");
      if (moved.outcome !== "succeeded") {
        throw new Error("expected move");
      }

      const value = asMove(moved.value);
      expect(value.application.currentStageId).toBe(prepared.interviewStageId);
      expect(value.application.version).toBe(2);
      expect(value.stageTransition).toMatchObject({
        applicationId: prepared.application.id,
        fromStageId: prepared.screeningStageId,
        toStageId: prepared.interviewStageId,
        actorId: recruiter.id,
      });
      expect(value.decision).toMatchObject({
        kind: "stage_move",
        justification: "Ready for interview",
        actorId: recruiter.id,
        citedEvaluationIds: [evaluationId],
        stageTransitionId: value.stageTransition.id,
      });

      expect(await harness.countStageTransitions(prepared.application.id)).toBe(
        1,
      );
      expect(
        await harness.countApplicationDecisions(prepared.application.id),
      ).toBe(1);

      const audit = await harness.findAuditEntry(moved.operationId);
      expect(audit).toMatchObject({
        operationName: "moveApplication",
        result: "succeeded",
        actorId: recruiter.id,
      });
      const payload = await harness.findAuditPayload(moved.operationId);
      expect(payload).toMatchObject({
        schemaName: "moveApplication",
        fromStageId: prepared.screeningStageId,
        toStageId: prepared.interviewStageId,
        citedEvaluationCount: 1,
        applicationVersion: 2,
      });
      expect(JSON.stringify(payload)).not.toContain("Ready for interview");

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
      expect(replay.value).toEqual(moved.value);
      expect(await harness.countAuditEntries()).toBe(auditCount);
      expect(await harness.countStageTransitions(prepared.application.id)).toBe(
        1,
      );
    } finally {
      await cleanup();
    }
  });

  run("rejects same Stage, Stage of another Job, terminal Application, blank justification, version conflict, and unknown citations", async () => {
    const { harness, cleanup } = await create({ now: () => FIXED_NOW });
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
      const otherJob = await prepareActiveApplication(
        harness,
        recruiter,
      );

      const sameStage = await harness.application.execute(
        {
          type: "moveApplication",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          stageId: prepared.screeningStageId,
          justification: "Stay",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ same: true }),
          },
        },
      );
      expect(sameStage).toMatchObject({
        outcome: "rejected",
        code: "same_stage",
      });

      const foreign = await harness.application.execute(
        {
          type: "moveApplication",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          stageId: otherJob.interviewStageId,
          justification: "Foreign job stage",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ foreign: true }),
          },
        },
      );
      expect(foreign).toMatchObject({
        outcome: "rejected",
        code: "stage_not_in_process",
      });

      await harness.setApplicationStatus(prepared.application.id, "hired");
      const terminal = await harness.application.execute(
        {
          type: "moveApplication",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          stageId: prepared.interviewStageId,
          justification: "Already hired",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ terminal: true }),
          },
        },
      );
      expect(terminal).toMatchObject({
        outcome: "rejected",
        code: "application_not_active",
      });
      await harness.setApplicationStatus(prepared.application.id, "active");

      const blank = await harness.application.execute(
        {
          type: "moveApplication",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          stageId: prepared.interviewStageId,
          justification: "   ",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ blank: true }),
          },
        },
      );
      expect(blank).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const stale = await harness.application.execute(
        {
          type: "moveApplication",
          applicationId: prepared.application.id,
          expectedVersion: 99,
          stageId: prepared.interviewStageId,
          justification: "Stale",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ stale: true }),
          },
        },
      );
      expect(stale).toMatchObject({
        outcome: "rejected",
        code: "version_conflict",
      });

      const unknownCitation = await harness.application.execute(
        {
          type: "moveApplication",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          stageId: prepared.interviewStageId,
          justification: "Cite missing",
          citedEvaluationIds: ["99999999-9999-4999-8999-999999999999"],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ cite: true }),
          },
        },
      );
      expect(unknownCitation).toMatchObject({
        outcome: "rejected",
        code: "cited_evaluation_not_found",
      });

      expect(await harness.countStageTransitions(prepared.application.id)).toBe(
        0,
      );
      expect(
        await harness.countApplicationDecisions(prepared.application.id),
      ).toBe(0);
    } finally {
      await cleanup();
    }
  });

  run("concurrent moves with separate transactions yield one winner, stable loser, and no duplicate facts", async () => {
    const { harness, cleanup } = await create({ now: () => MOVE_AT });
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

      const [first, second] = await Promise.all([
        harness.application.execute(
          {
            type: "moveApplication",
            applicationId: prepared.application.id,
            expectedVersion: 1,
            stageId: prepared.interviewStageId,
            justification: "Move A",
          },
          {
            actor: recruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor({ race: "a" }),
            },
          },
        ),
        harness.application.execute(
          {
            type: "moveApplication",
            applicationId: prepared.application.id,
            expectedVersion: 1,
            stageId: prepared.offerStageId,
            justification: "Move B",
          },
          {
            actor: recruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor({ race: "b" }),
            },
          },
        ),
      ]);

      const successes = [first, second].filter(
        (result) => result.outcome === "succeeded",
      );
      const conflicts = [first, second].filter(
        (result) =>
          result.outcome === "rejected" && result.code === "version_conflict",
      );
      expect(successes).toHaveLength(1);
      expect(conflicts).toHaveLength(1);
      expect(await harness.countStageTransitions(prepared.application.id)).toBe(
        1,
      );
      expect(
        await harness.countApplicationDecisions(prepared.application.id),
      ).toBe(1);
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
  offerStageId: string;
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
  const withRubric = asJob(rubric.value);

  await completeStoredDraftJob({
    transactions: harness.transactions,
    jobId: withRubric.id,
  });

  const opened = await harness.application.execute(
    {
      type: "openJob",
      jobId: withRubric.id,
      expectedVersion: withRubric.version,
    },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ open: job.id }),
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
    offerStageId: offer.id,
  };
}
