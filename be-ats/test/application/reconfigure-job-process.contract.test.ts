import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import {
  isJobRepresentation,
  type AtsApplication,
} from "../../src/application/ats-application.js";
import type { JobRepresentation } from "../../src/application/contracts/commands.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";

interface ReconfigureHarness {
  application: AtsApplication;
  provisionActor(input: ProvisionActorInput): Promise<Actor>;
  countAuditEntries(): Promise<number>;
  findAuditEntry(operationId: string): Promise<{
    operationName: string;
    result: "succeeded" | "rejected";
    actorId: string;
    delegatedRecruiterId: string | null;
    correlationId: string;
    causationId: string | null;
    resourceIds: string[];
  } | null>;
  freezeJobConfiguration(jobId: string, frozenAt: Date): Promise<void>;
  withIdempotencyLockHeld(
    input: { actorId: string; key: string; fingerprint: string },
    during: () => Promise<void>,
  ): Promise<void>;
}

const FIXED_NOW = new Date("2026-07-18T13:00:00.000Z");
const LATER = new Date("2026-07-18T14:00:00.000Z");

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

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: ReconfigureHarness;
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
      harness: ReconfigureHarness;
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
])("reconfigure job process on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("renames, reorders, adds, and removes Stages while preserving retained IDs", async () => {
    const createId = sequentialIds([
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
      "55555555-5555-4555-8555-555555555555",
      "66666666-6666-4666-8666-666666666666",
      "77777777-7777-4777-8777-777777777777",
    ]);
    let clock = FIXED_NOW;
    const { harness, cleanup } = await create({
      createId,
      now: () => clock,
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const createCommand = {
        type: "createJob" as const,
        title: "Staff Engineer",
      };
      const created = await harness.application.execute(createCommand, {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency: {
          key: `key-${randomUUID()}`,
          fingerprint: fingerprintFor({ title: "create" }),
        },
      });
      expect(created.outcome).toBe("succeeded");
      if (created.outcome !== "succeeded") {
        throw new Error(
          `expected createJob success, got ${JSON.stringify(created)}`,
        );
      }

      const screeningId = asJob(created.value).hiringProcess.stages[0]?.id;
      const interviewId = asJob(created.value).hiringProcess.stages[1]?.id;
      if (screeningId === undefined || interviewId === undefined) {
        throw new Error("expected default Stages");
      }

      clock = LATER;
      const correlationId = randomUUID();
      const result = await harness.application.execute(
        {
          type: "reconfigureHiringProcess",
          jobId: created.value.id,
          expectedVersion: 1,
          stages: [
            { id: interviewId, name: "Deep Interview" },
            { name: "Take-home" },
            { id: screeningId, name: "Phone Screen" },
          ],
        },
        {
          actor: recruiter,
          correlationId,
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ stages: "reordered" }),
          },
        },
      );

      expect(result).toMatchObject({
        outcome: "succeeded",
        operationId: "77777777-7777-4777-8777-777777777777",
        value: {
          id: "11111111-1111-4111-8111-111111111111",
          title: "Staff Engineer",
          description: null,
          status: "draft",
          version: 2,
          createdAt: "2026-07-18T13:00:00.000Z",
          updatedAt: "2026-07-18T14:00:00.000Z",
          hiringProcess: {
            stages: [
              {
                id: interviewId,
                name: "Deep Interview",
                position: 0,
              },
              {
                id: "66666666-6666-4666-8666-666666666666",
                name: "Take-home",
                position: 1,
              },
              {
                id: screeningId,
                name: "Phone Screen",
                position: 2,
              },
            ],
          },
          evaluationRubric: {
            stages: [],
          },
        },
      });

      const audit = await harness.findAuditEntry(
        "77777777-7777-4777-8777-777777777777",
      );
      expect(audit).toEqual({
        operationName: "reconfigureHiringProcess",
        result: "succeeded",
        actorId: recruiter.id,
        delegatedRecruiterId: null,
        correlationId,
        causationId: null,
        resourceIds: [created.value.id],
      });
    } finally {
      await cleanup();
    }
  });

  run("rejects blank or duplicate Stage names and an empty Hiring Process", async () => {
    const { harness, cleanup } = await create();
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const created = await harness.application.execute(
        {
          type: "createJob",
          title: "Staff Engineer",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ title: "create-invariants" }),
          },
        },
      );
      if (created.outcome !== "succeeded") {
        throw new Error("expected createJob success");
      }
      const stageId = asJob(created.value).hiringProcess.stages[0]?.id;
      if (stageId === undefined) {
        throw new Error("expected a Stage");
      }

      const empty = await harness.application.execute(
        {
          type: "reconfigureHiringProcess",
          jobId: created.value.id,
          expectedVersion: 1,
          stages: [],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ stages: "empty" }),
          },
        },
      );
      expect(empty).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const blank = await harness.application.execute(
        {
          type: "reconfigureHiringProcess",
          jobId: created.value.id,
          expectedVersion: 1,
          stages: [{ id: stageId, name: "   " }],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ stages: "blank" }),
          },
        },
      );
      expect(blank).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const duplicate = await harness.application.execute(
        {
          type: "reconfigureHiringProcess",
          jobId: created.value.id,
          expectedVersion: 1,
          stages: [
            { id: stageId, name: "Screening" },
            { name: " screening " },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ stages: "duplicate" }),
          },
        },
      );
      expect(duplicate).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const detail = await harness.application.execute(
        {
          type: "reconfigureHiringProcess",
          jobId: created.value.id,
          expectedVersion: 1,
          stages: asJob(created.value).hiringProcess.stages.map((stage) => ({
            id: stage.id,
            name: stage.name,
          })),
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ stages: "noop-keep" }),
          },
        },
      );
      expect(detail.outcome).toBe("succeeded");
      if (detail.outcome === "succeeded") {
        expect(detail.value.version).toBe(2);
        expect(asJob(detail.value).hiringProcess.stages).toHaveLength(3);
      }
    } finally {
      await cleanup();
    }
  });

  run("configures Evaluation Rubric Criteria ordered by Stage and preserves retained IDs", async () => {
    const createId = sequentialIds([
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
      "55555555-5555-4555-8555-555555555555",
      "66666666-6666-4666-8666-666666666666",
      "77777777-7777-4777-8777-777777777777",
      "88888888-8888-4888-8888-888888888888",
      "99999999-9999-4999-8999-999999999999",
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    ]);
    let clock = FIXED_NOW;
    const { harness, cleanup } = await create({
      createId,
      now: () => clock,
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const created = await harness.application.execute(
        {
          type: "createJob",
          title: "Staff Engineer",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ title: "create-rubric" }),
          },
        },
      );
      if (created.outcome !== "succeeded") {
        throw new Error("expected createJob success");
      }
      const screeningId = asJob(created.value).hiringProcess.stages[0]?.id;
      const interviewId = asJob(created.value).hiringProcess.stages[1]?.id;
      if (screeningId === undefined || interviewId === undefined) {
        throw new Error("expected default Stages");
      }

      clock = LATER;
      const firstRubric = await harness.application.execute(
        {
          type: "reconfigureEvaluationRubric",
          jobId: created.value.id,
          expectedVersion: 1,
          stages: [
            {
              stageId: interviewId,
              criteria: [
                {
                  name: "System design",
                  description: "Explains trade-offs clearly.",
                },
              ],
            },
            {
              stageId: screeningId,
              criteria: [
                {
                  name: "Communication",
                  description: "Writes clearly.",
                },
                {
                  name: "Basics",
                  description: "Covers fundamentals.",
                },
              ],
            },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ rubric: "first" }),
          },
        },
      );

      expect(firstRubric.outcome).toBe("succeeded");
      if (firstRubric.outcome !== "succeeded") {
        throw new Error("expected rubric success");
      }
      expect(asJob(firstRubric.value).evaluationRubric).toEqual({
        stages: [
          {
            stageId: screeningId,
            criteria: [
              {
                id: "77777777-7777-4777-8777-777777777777",
                name: "Communication",
                description: "Writes clearly.",
                position: 0,
              },
              {
                id: "88888888-8888-4888-8888-888888888888",
                name: "Basics",
                description: "Covers fundamentals.",
                position: 1,
              },
            ],
          },
          {
            stageId: interviewId,
            criteria: [
              {
                id: "66666666-6666-4666-8666-666666666666",
                name: "System design",
                description: "Explains trade-offs clearly.",
                position: 0,
              },
            ],
          },
        ],
      });
      expect(firstRubric.value.version).toBe(2);
      expect(firstRubric.operationId).toBe(
        "99999999-9999-4999-8999-999999999999",
      );

      const communicationId =
        asJob(firstRubric.value).evaluationRubric.stages[0]?.criteria[0]?.id;
      if (communicationId === undefined) {
        throw new Error("expected Communication Criterion");
      }

      clock = new Date("2026-07-18T15:00:00.000Z");
      const renamed = await harness.application.execute(
        {
          type: "reconfigureEvaluationRubric",
          jobId: created.value.id,
          expectedVersion: 2,
          stages: [
            {
              stageId: screeningId,
              criteria: [
                {
                  id: communicationId,
                  name: "Written communication",
                  description: "Writes clearly and concisely.",
                },
              ],
            },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ rubric: "rename" }),
          },
        },
      );

      expect(renamed.outcome).toBe("succeeded");
      if (renamed.outcome !== "succeeded") {
        throw new Error("expected rename success");
      }
      expect(renamed.value.version).toBe(3);
      expect(asJob(renamed.value).evaluationRubric).toEqual({
        stages: [
          {
            stageId: screeningId,
            criteria: [
              {
                id: communicationId,
                name: "Written communication",
                description: "Writes clearly and concisely.",
                position: 0,
              },
            ],
          },
        ],
      });
    } finally {
      await cleanup();
    }
  });

  run("rejects removing a Stage that still has Criteria, then allows removal after clearing them", async () => {
    const { harness, cleanup } = await create();
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const created = await harness.application.execute(
        {
          type: "createJob",
          title: "Staff Engineer",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ title: "stage-criteria" }),
          },
        },
      );
      if (created.outcome !== "succeeded") {
        throw new Error("expected createJob success");
      }
      const [screening, interview, offer] = asJob(created.value).hiringProcess.stages;
      if (
        screening === undefined ||
        interview === undefined ||
        offer === undefined
      ) {
        throw new Error("expected three Stages");
      }

      const withCriteria = await harness.application.execute(
        {
          type: "reconfigureEvaluationRubric",
          jobId: created.value.id,
          expectedVersion: 1,
          stages: [
            {
              stageId: offer.id,
              criteria: [
                {
                  name: "Negotiation",
                  description: "Handles offer conversations.",
                },
              ],
            },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ rubric: "offer" }),
          },
        },
      );
      expect(withCriteria.outcome).toBe("succeeded");

      const blocked = await harness.application.execute(
        {
          type: "reconfigureHiringProcess",
          jobId: created.value.id,
          expectedVersion: 2,
          stages: [
            { id: screening.id, name: screening.name },
            { id: interview.id, name: interview.name },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ stages: "remove-offer" }),
          },
        },
      );
      expect(blocked).toMatchObject({
        outcome: "rejected",
        code: "stage_has_criteria",
      });

      const cleared = await harness.application.execute(
        {
          type: "reconfigureEvaluationRubric",
          jobId: created.value.id,
          expectedVersion: 2,
          stages: [],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ rubric: "clear" }),
          },
        },
      );
      expect(cleared.outcome).toBe("succeeded");

      const removed = await harness.application.execute(
        {
          type: "reconfigureHiringProcess",
          jobId: created.value.id,
          expectedVersion: 3,
          stages: [
            { id: screening.id, name: screening.name },
            { id: interview.id, name: interview.name },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ stages: "remove-offer-ok" }),
          },
        },
      );
      expect(removed.outcome).toBe("succeeded");
      if (removed.outcome === "succeeded") {
        expect(asJob(removed.value).hiringProcess.stages.map((stage) => stage.id)).toEqual(
          [screening.id, interview.id],
        );
        expect(asJob(removed.value).evaluationRubric.stages).toEqual([]);
      }
    } finally {
      await cleanup();
    }
  });

  run("rejects configuration after freeze and version conflicts without partial mutation", async () => {
    const { harness, cleanup } = await create();
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const created = await harness.application.execute(
        {
          type: "createJob",
          title: "Staff Engineer",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ title: "freeze-version" }),
          },
        },
      );
      if (created.outcome !== "succeeded") {
        throw new Error("expected createJob success");
      }
      const stages = asJob(created.value).hiringProcess.stages.map((stage) => ({
        id: stage.id,
        name: stage.name,
      }));

      const stale = await harness.application.execute(
        {
          type: "reconfigureHiringProcess",
          jobId: created.value.id,
          expectedVersion: 99,
          stages: [{ name: "Only" }],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ stages: "stale" }),
          },
        },
      );
      expect(stale).toMatchObject({
        outcome: "rejected",
        code: "version_conflict",
      });
      if (stale.outcome !== "rejected" || stale.operationId === undefined) {
        throw new Error("expected audited version conflict");
      }
      await expect(harness.findAuditEntry(stale.operationId)).resolves.toMatchObject(
        {
          operationName: "reconfigureHiringProcess",
          result: "rejected",
        },
      );

      const kept = await harness.application.execute(
        {
          type: "reconfigureHiringProcess",
          jobId: created.value.id,
          expectedVersion: 1,
          stages,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ stages: "confirm-unchanged" }),
          },
        },
      );
      expect(kept.outcome).toBe("succeeded");
      if (kept.outcome === "succeeded") {
        expect(asJob(kept.value).hiringProcess.stages).toHaveLength(3);
        expect(kept.value.version).toBe(2);
      }

      await harness.freezeJobConfiguration(created.value.id, LATER);

      const frozen = await harness.application.execute(
        {
          type: "reconfigureHiringProcess",
          jobId: created.value.id,
          expectedVersion: 2,
          stages: [{ name: "Too late" }],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ stages: "frozen" }),
          },
        },
      );
      expect(frozen).toMatchObject({
        outcome: "rejected",
        code: "configuration_frozen",
      });

      const frozenStageId = asJob(created.value).hiringProcess.stages[0]?.id;
      if (frozenStageId === undefined) {
        throw new Error("expected a Stage");
      }

      const frozenRubric = await harness.application.execute(
        {
          type: "reconfigureEvaluationRubric",
          jobId: created.value.id,
          expectedVersion: 2,
          stages: [
            {
              stageId: frozenStageId,
              criteria: [
                { name: "Too late", description: "Should not persist." },
              ],
            },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ rubric: "frozen" }),
          },
        },
      );
      expect(frozenRubric).toMatchObject({
        outcome: "rejected",
        code: "configuration_frozen",
      });
    } finally {
      await cleanup();
    }
  });

  run("rolls back Hiring Process changes when persistence fails mid-command", async () => {
    const collidingOperationId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const ids = [
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
      collidingOperationId,
      "66666666-6666-4666-8666-666666666666",
      collidingOperationId,
      "88888888-8888-4888-8888-888888888888",
    ];
    let nextId = 0;
    const { harness, cleanup } = await create({
      createId: () => {
        const id = ids[nextId];
        if (id === undefined) {
          throw new Error("exhausted deterministic ids");
        }
        nextId += 1;
        return id;
      },
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const created = await harness.application.execute(
        {
          type: "createJob",
          title: "Original",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ title: "rollback-create" }),
          },
        },
      );
      expect(created.outcome).toBe("succeeded");
      if (created.outcome !== "succeeded") {
        throw new Error("expected createJob success");
      }
      const auditsAfterCreate = await harness.countAuditEntries();

      await expect(
        harness.application.execute(
          {
            type: "reconfigureHiringProcess",
            jobId: created.value.id,
            expectedVersion: 1,
            stages: [{ name: "Only Stage" }],
          },
          {
            actor: recruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor({ stages: "rollback" }),
            },
          },
        ),
      ).rejects.toThrow();

      await expect(harness.countAuditEntries()).resolves.toBe(auditsAfterCreate);

      const restored = await harness.application.execute(
        {
          type: "reconfigureHiringProcess",
          jobId: created.value.id,
          expectedVersion: 1,
          stages: asJob(created.value).hiringProcess.stages.map((stage) => ({
            id: stage.id,
            name: stage.name,
          })),
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ stages: "after-rollback" }),
          },
        },
      );
      expect(restored.outcome).toBe("succeeded");
      if (restored.outcome === "succeeded") {
        expect(asJob(restored.value).hiringProcess.stages).toHaveLength(3);
        expect(restored.value.version).toBe(2);
      }
    } finally {
      await cleanup();
    }
  });

  run("rejects blank or duplicate Criterion names within a Stage", async () => {
    const { harness, cleanup } = await create();
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const created = await harness.application.execute(
        {
          type: "createJob",
          title: "Staff Engineer",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ title: "criterion-invariants" }),
          },
        },
      );
      if (created.outcome !== "succeeded") {
        throw new Error("expected createJob success");
      }
      const stageId = asJob(created.value).hiringProcess.stages[0]?.id;
      if (stageId === undefined) {
        throw new Error("expected a Stage");
      }

      const blank = await harness.application.execute(
        {
          type: "reconfigureEvaluationRubric",
          jobId: created.value.id,
          expectedVersion: 1,
          stages: [
            {
              stageId,
              criteria: [{ name: "   ", description: "Valid description." }],
            },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ rubric: "blank-name" }),
          },
        },
      );
      expect(blank).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const duplicate = await harness.application.execute(
        {
          type: "reconfigureEvaluationRubric",
          jobId: created.value.id,
          expectedVersion: 1,
          stages: [
            {
              stageId,
              criteria: [
                { name: "Communication", description: "First." },
                { name: " communication ", description: "Second." },
              ],
            },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ rubric: "duplicate-name" }),
          },
        },
      );
      expect(duplicate).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });
    } finally {
      await cleanup();
    }
  });

  run("rolls back Evaluation Rubric changes when persistence fails mid-command", async () => {
    const collidingOperationId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const ids = [
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
      collidingOperationId,
      "66666666-6666-4666-8666-666666666666",
      collidingOperationId,
      "88888888-8888-4888-8888-888888888888",
    ];
    let nextId = 0;
    const { harness, cleanup } = await create({
      createId: () => {
        const id = ids[nextId];
        if (id === undefined) {
          throw new Error("exhausted deterministic ids");
        }
        nextId += 1;
        return id;
      },
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const created = await harness.application.execute(
        {
          type: "createJob",
          title: "Original",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ title: "rubric-rollback-create" }),
          },
        },
      );
      expect(created.outcome).toBe("succeeded");
      if (created.outcome !== "succeeded") {
        throw new Error("expected createJob success");
      }
      const stageId = asJob(created.value).hiringProcess.stages[0]?.id;
      if (stageId === undefined) {
        throw new Error("expected a Stage");
      }
      const auditsAfterCreate = await harness.countAuditEntries();

      await expect(
        harness.application.execute(
          {
            type: "reconfigureEvaluationRubric",
            jobId: created.value.id,
            expectedVersion: 1,
            stages: [
              {
                stageId,
                criteria: [
                  {
                    name: "Should roll back",
                    description: "Must not persist.",
                  },
                ],
              },
            ],
          },
          {
            actor: recruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor({ rubric: "rollback" }),
            },
          },
        ),
      ).rejects.toThrow();

      await expect(harness.countAuditEntries()).resolves.toBe(auditsAfterCreate);

      const restored = await harness.application.execute(
        {
          type: "reconfigureEvaluationRubric",
          jobId: created.value.id,
          expectedVersion: 1,
          stages: [],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ rubric: "after-rollback" }),
          },
        },
      );
      expect(restored.outcome).toBe("succeeded");
      if (restored.outcome === "succeeded") {
        expect(asJob(restored.value).evaluationRubric.stages).toEqual([]);
        expect(restored.value.version).toBe(2);
      }
    } finally {
      await cleanup();
    }
  });
});
