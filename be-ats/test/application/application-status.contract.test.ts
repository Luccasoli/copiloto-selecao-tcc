import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import {
  isApplicationRepresentation,
  isApplicationStatusChangeRepresentation,
  isJobRepresentation,
  type AtsApplication,
} from "../../src/application/ats-application.js";
import type {
  ApplicationRepresentation,
  ApplicationStatusChangeRepresentation,
  JobRepresentation,
} from "../../src/application/contracts/commands.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import type { TransactionManager } from "../../src/application/persistence/unit-of-work.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";
import { completeStoredDraftJob } from "../support/complete-job.js";
import { screeningAnswersForQuestions } from "../support/screening-answers.js";

interface StatusHarness {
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
const DECISION_AT = new Date("2026-07-18T16:00:00.000Z");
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

function asStatusChange(
  value: unknown,
): ApplicationStatusChangeRepresentation {
  if (
    !isApplicationStatusChangeRepresentation(
      value as ApplicationStatusChangeRepresentation,
    )
  ) {
    throw new Error("expected ApplicationStatusChangeRepresentation");
  }
  return value as ApplicationStatusChangeRepresentation;
}

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: StatusHarness;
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
      harness: StatusHarness;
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
])("Application status change contract ($name)", ({ name, create }) => {
  const run = name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("hires an active Application and records Decision, audit, and idempotent replay", async () => {
    const { harness, cleanup } = await create({ now: () => DECISION_AT });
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
        type: "hireApplication" as const,
        applicationId: prepared.application.id,
        expectedVersion: prepared.application.version,
        justification: "Strong hire",
        citedEvaluationIds: [evaluationId],
      };
      const idempotency = {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor(command),
      };

      const hired = await harness.application.execute(command, {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency,
      });

      expect(hired.outcome).toBe("succeeded");
      if (hired.outcome !== "succeeded") {
        throw new Error("expected hire");
      }

      const value = asStatusChange(hired.value);
      expect(value.application).toMatchObject({
        id: prepared.application.id,
        status: "hired",
        currentStageId: prepared.screeningStageId,
        version: 2,
      });
      expect(value.decision).toMatchObject({
        kind: "hire",
        justification: "Strong hire",
        actorId: recruiter.id,
        citedEvaluationIds: [evaluationId],
        stageTransitionId: null,
      });
      expect(await harness.countStageTransitions(prepared.application.id)).toBe(
        0,
      );
      expect(
        await harness.countApplicationDecisions(prepared.application.id),
      ).toBe(1);

      const audit = await harness.findAuditEntry(hired.operationId);
      expect(audit).toMatchObject({
        operationName: "hireApplication",
        result: "succeeded",
        actorId: recruiter.id,
      });
      const payload = await harness.findAuditPayload(hired.operationId);
      expect(payload).toMatchObject({
        schemaName: "hireApplication",
        decisionId: value.decision.id,
        toStatus: "hired",
        citedEvaluationCount: 1,
        applicationVersion: 2,
      });
      expect(JSON.stringify(payload)).not.toContain("Strong hire");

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
      expect(replay.value).toEqual(hired.value);
      expect(await harness.countAuditEntries()).toBe(auditCount);
      expect(
        await harness.countApplicationDecisions(prepared.application.id),
      ).toBe(1);
    } finally {
      await cleanup();
    }
  });

  run("rejects, withdraws without justification, and reopens terminal Applications", async () => {
    const { harness, cleanup } = await create({ now: () => DECISION_AT });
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

      const rejected = await harness.application.execute(
        {
          type: "rejectApplication",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          justification: "Not a fit",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ reject: true }),
          },
        },
      );
      expect(rejected.outcome).toBe("succeeded");
      if (rejected.outcome !== "succeeded") {
        throw new Error("expected reject");
      }
      expect(asStatusChange(rejected.value).application.status).toBe(
        "rejected",
      );

      const reopened = await harness.application.execute(
        {
          type: "reopenApplication",
          applicationId: prepared.application.id,
          expectedVersion: 2,
          justification: "Reconsider",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ reopen: true }),
          },
        },
      );
      expect(reopened.outcome).toBe("succeeded");
      if (reopened.outcome !== "succeeded") {
        throw new Error("expected reopen");
      }
      const reopenedValue = asStatusChange(reopened.value);
      expect(reopenedValue.application).toMatchObject({
        status: "active",
        currentStageId: prepared.screeningStageId,
        version: 3,
      });
      expect(reopenedValue.decision.kind).toBe("reopen");

      const withdrawn = await harness.application.execute(
        {
          type: "withdrawApplication",
          applicationId: prepared.application.id,
          expectedVersion: 3,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ withdraw: true }),
          },
        },
      );
      expect(withdrawn.outcome).toBe("succeeded");
      if (withdrawn.outcome !== "succeeded") {
        throw new Error("expected withdraw");
      }
      const withdrawnValue = asStatusChange(withdrawn.value);
      expect(withdrawnValue.application.status).toBe("withdrawn");
      expect(withdrawnValue.decision).toMatchObject({
        kind: "withdraw",
        justification: "",
      });

      expect(
        await harness.countApplicationDecisions(prepared.application.id),
      ).toBe(3);
      expect(await harness.countStageTransitions(prepared.application.id)).toBe(
        0,
      );
    } finally {
      await cleanup();
    }
  });

  run("rejects incompatible transitions, blank required justification, unknown citations, and version conflict", async () => {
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

      await harness.setApplicationStatus(prepared.application.id, "hired");
      const repeated = await harness.application.execute(
        {
          type: "hireApplication",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          justification: "Again",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ repeated: true }),
          },
        },
      );
      expect(repeated).toMatchObject({
        outcome: "rejected",
        code: "invalid_status_transition",
      });
      await harness.setApplicationStatus(prepared.application.id, "active");

      const reopenActive = await harness.application.execute(
        {
          type: "reopenApplication",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          justification: "Still active",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ reopenActive: true }),
          },
        },
      );
      expect(reopenActive).toMatchObject({
        outcome: "rejected",
        code: "invalid_status_transition",
      });

      const blank = await harness.application.execute(
        {
          type: "rejectApplication",
          applicationId: prepared.application.id,
          expectedVersion: 1,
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
          type: "hireApplication",
          applicationId: prepared.application.id,
          expectedVersion: 99,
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
          type: "hireApplication",
          applicationId: prepared.application.id,
          expectedVersion: 1,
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

      expect(
        await harness.countApplicationDecisions(prepared.application.id),
      ).toBe(0);
    } finally {
      await cleanup();
    }
  });

  run("concurrent status changes yield one winner, stable loser, and no duplicate decisions", async () => {
    const { harness, cleanup } = await create({ now: () => DECISION_AT });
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
            type: "hireApplication",
            applicationId: prepared.application.id,
            expectedVersion: 1,
            justification: "Hire A",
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
            type: "rejectApplication",
            applicationId: prepared.application.id,
            expectedVersion: 1,
            justification: "Reject B",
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
  if (screening === undefined) {
    throw new Error("expected screening");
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
  };
}
