import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import {
  isEvaluationRepresentation,
  isJobRepresentation,
  isApplicationRepresentation,
  type AtsApplication,
} from "../../src/application/ats-application.js";
import type {
  ApplicationRepresentation,
  EvaluationRepresentation,
  JobRepresentation,
} from "../../src/application/contracts/commands.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import type { TransactionManager } from "../../src/application/persistence/unit-of-work.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";
import { completeStoredDraftJob } from "../support/complete-job.js";
import { screeningAnswersForQuestions } from "../support/screening-answers.js";

interface EvaluationHarness {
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
  countEvaluations(applicationId: string): Promise<number>;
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

function asEvaluation(value: unknown): EvaluationRepresentation {
  if (!isEvaluationRepresentation(value as EvaluationRepresentation)) {
    throw new Error("expected EvaluationRepresentation");
  }
  return value as EvaluationRepresentation;
}

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: EvaluationHarness;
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
      harness: EvaluationHarness;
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
])("Submit Evaluation contract ($name)", ({ name, create }) => {
  const run = name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("submits a complete Evaluation with audit and idempotent replay without bumping Application version", async () => {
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
      const criterion = prepared.screeningCriteria[0];
      if (criterion === undefined) {
        throw new Error("expected screening criterion");
      }

      const command = {
        type: "submitEvaluation" as const,
        applicationId: prepared.application.id,
        expectedVersion: prepared.application.version,
        recommendation: "yes" as const,
        responses: [
          {
            criterionId: criterion.id,
            score: 4,
            evidence: "Strong screening signal",
          },
        ],
      };
      const idempotency = {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor(command),
      };

      const submitted = await harness.application.execute(command, {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency,
      });

      expect(submitted.outcome).toBe("succeeded");
      if (submitted.outcome !== "succeeded") {
        throw new Error("expected submit");
      }

      const value = asEvaluation(submitted.value);
      expect(value).toMatchObject({
        applicationId: prepared.application.id,
        stageId: prepared.screeningStageId,
        actorId: recruiter.id,
        recommendation: "yes",
        supersedesEvaluationId: null,
        responses: [
          {
            criterionId: criterion.id,
            score: 4,
            evidence: "Strong screening signal",
          },
        ],
        application: {
          id: prepared.application.id,
          version: 1,
          status: "active",
          currentStageId: prepared.screeningStageId,
        },
      });
      expect(value.recordedAt).toBe(RECORDED_AT.toISOString());
      expect(await harness.countEvaluations(prepared.application.id)).toBe(1);

      const audit = await harness.findAuditEntry(submitted.operationId);
      expect(audit).toMatchObject({
        operationName: "submitEvaluation",
        result: "succeeded",
        actorId: recruiter.id,
      });
      const payload = await harness.findAuditPayload(submitted.operationId);
      expect(payload).toMatchObject({
        schemaName: "submitEvaluation",
        evaluationId: value.id,
        stageId: prepared.screeningStageId,
        recommendation: "yes",
        responseCount: 1,
        applicationVersion: 1,
        supersedesEvaluationId: null,
      });
      expect(JSON.stringify(payload)).not.toContain("Strong screening signal");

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
      expect(asEvaluation(replay.value).id).toBe(value.id);
      expect(await harness.countAuditEntries()).toBe(auditCount);
      expect(await harness.countEvaluations(prepared.application.id)).toBe(1);
    } finally {
      await cleanup();
    }
  });

  run("allows independent Evaluations from multiple Actors and supersedes with a stable conflict on race", async () => {
    const { harness, cleanup } = await create({ now: () => RECORDED_AT });
    try {
      const firstRecruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const secondRecruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Grace Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const prepared = await prepareActiveApplication(
        harness,
        firstRecruiter,
      );
      const criterion = prepared.screeningCriteria[0];
      if (criterion === undefined) {
        throw new Error("expected screening criterion");
      }

      const first = await harness.application.execute(
        {
          type: "submitEvaluation",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          recommendation: "no",
          responses: [
            {
              criterionId: criterion.id,
              score: 2,
              evidence: "Ada initial",
            },
          ],
        },
        {
          actor: firstRecruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ who: "ada-1" }),
          },
        },
      );
      expect(first.outcome).toBe("succeeded");
      if (first.outcome !== "succeeded") {
        throw new Error("expected first");
      }
      const original = asEvaluation(first.value);

      const peer = await harness.application.execute(
        {
          type: "submitEvaluation",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          recommendation: "yes",
          responses: [
            {
              criterionId: criterion.id,
              score: 5,
              evidence: "Grace independent",
            },
          ],
        },
        {
          actor: secondRecruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ who: "grace" }),
          },
        },
      );
      expect(peer.outcome).toBe("succeeded");
      expect(await harness.countEvaluations(prepared.application.id)).toBe(2);

      const [raceA, raceB] = await Promise.all([
        harness.application.execute(
          {
            type: "submitEvaluation",
            applicationId: prepared.application.id,
            expectedVersion: 1,
            recommendation: "yes",
            responses: [
              {
                criterionId: criterion.id,
                score: 4,
                evidence: "Ada correction A",
              },
            ],
            supersedesEvaluationId: original.id,
          },
          {
            actor: firstRecruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor({ race: "a" }),
            },
          },
        ),
        harness.application.execute(
          {
            type: "submitEvaluation",
            applicationId: prepared.application.id,
            expectedVersion: 1,
            recommendation: "strong_yes",
            responses: [
              {
                criterionId: criterion.id,
                score: 5,
                evidence: "Ada correction B",
              },
            ],
            supersedesEvaluationId: original.id,
          },
          {
            actor: firstRecruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor({ race: "b" }),
            },
          },
        ),
      ]);

      const successes = [raceA, raceB].filter(
        (result) => result.outcome === "succeeded",
      );
      const conflicts = [raceA, raceB].filter(
        (result) =>
          result.outcome === "rejected" &&
          result.code === "supersede_conflict",
      );
      expect(successes).toHaveLength(1);
      expect(conflicts).toHaveLength(1);
      expect(await harness.countEvaluations(prepared.application.id)).toBe(3);

      const foreign = await harness.application.execute(
        {
          type: "submitEvaluation",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          recommendation: "no",
          responses: [
            {
              criterionId: criterion.id,
              score: 1,
              evidence: "Cannot take over Ada",
            },
          ],
          supersedesEvaluationId: original.id,
        },
        {
          actor: secondRecruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ who: "grace-bad" }),
          },
        },
      );
      expect(foreign).toMatchObject({
        outcome: "rejected",
        code: "supersede_forbidden",
      });
    } finally {
      await cleanup();
    }
  });

  run("rejects incomplete responses and stale Application version", async () => {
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
      const criterion = prepared.screeningCriteria[0];
      if (criterion === undefined) {
        throw new Error("expected screening criterion");
      }

      const incomplete = await harness.application.execute(
        {
          type: "submitEvaluation",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          recommendation: "yes",
          responses: [
            {
              criterionId: "99999999-9999-4999-8999-999999999999",
              score: 3,
              evidence: "wrong criterion",
            },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ bad: "criterion" }),
          },
        },
      );
      expect(incomplete).toMatchObject({
        outcome: "rejected",
        code: "incomplete_responses",
      });

      const moved = await harness.application.execute(
        {
          type: "moveApplication",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          stageId: prepared.interviewStageId,
          justification: "Advance",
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
          type: "submitEvaluation",
          applicationId: prepared.application.id,
          expectedVersion: 1,
          recommendation: "yes",
          responses: [
            {
              criterionId: criterion.id,
              score: 3,
              evidence: "stale version",
            },
          ],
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
      expect(await harness.countEvaluations(prepared.application.id)).toBe(0);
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
  screeningCriteria: ReadonlyArray<{ id: string; name: string }>;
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

  const screeningRubric = withRubric.evaluationRubric.stages.find(
    (stage) => stage.stageId === screening.id,
  );
  if (screeningRubric === undefined) {
    throw new Error("expected screening rubric");
  }

  return {
    application: asApplication(createdApplication.value),
    screeningStageId: screening.id,
    interviewStageId: interview.id,
    offerStageId: offer.id,
    screeningCriteria: screeningRubric.criteria,
  };
}

describe("Submit Evaluation via automation + Delegated-Recruiter-Id", () => {
  it("attributes Evaluation.actorId to the delegated recruiter", async () => {
    const harness = createMemoryAtsHarness({ now: () => RECORDED_AT });
    const recruiter = await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: `token-${randomUUID()}`,
    });
    const automation = await harness.provisionActor({
      type: "automation",
      displayName: "Selection Copilot",
      active: true,
      token: `token-${randomUUID()}`,
      allowedOperations: ["submitEvaluation"],
    });
    const prepared = await prepareActiveApplication(harness, recruiter);
    const criterion = prepared.screeningCriteria[0];
    if (criterion === undefined) {
      throw new Error("expected screening criterion");
    }

    const command = {
      type: "submitEvaluation" as const,
      applicationId: prepared.application.id,
      expectedVersion: prepared.application.version,
      recommendation: "yes" as const,
      responses: [
        {
          criterionId: criterion.id,
          score: 4,
          evidence: "Delegated confirm",
        },
      ],
    };

    const submitted = await harness.application.execute(command, {
      actor: automation,
      correlationId: randomUUID(),
      delegatedRecruiterId: recruiter.id,
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor(command),
      },
    });

    expect(submitted.outcome).toBe("succeeded");
    if (submitted.outcome !== "succeeded") {
      throw new Error("expected submit");
    }
    expect(asEvaluation(submitted.value).actorId).toBe(recruiter.id);
  });
});
