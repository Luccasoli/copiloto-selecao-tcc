import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import {
  isJobRepresentation,
  type AtsApplication,
} from "../../src/application/ats-application.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";

interface CreateJobHarness {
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
  withIdempotencyLockHeld(
    input: { actorId: string; key: string; fingerprint: string },
    during: () => Promise<void>,
  ): Promise<void>;
}

const FIXED_NOW = new Date("2026-07-18T13:00:00.000Z");
const IDS = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333",
  "44444444-4444-4444-8444-444444444444",
  "55555555-5555-4555-8555-555555555555",
];

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function fingerprintFor(payload: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: CreateJobHarness;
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
      harness: CreateJobHarness;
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
])("createJob on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("creates a draft Job with default Hiring Process via execute", async () => {
    let nextId = 0;
    const { harness, cleanup } = await create({
      createId: () => {
        const id = IDS[nextId];
        if (id === undefined) {
          throw new Error("exhausted deterministic ids");
        }
        nextId += 1;
        return id;
      },
      now: () => FIXED_NOW,
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const correlationId = randomUUID();
      const result = await harness.application.execute(
        {
          type: "createJob",
          title: "Staff Engineer",
        },
        {
          actor: recruiter,
          correlationId,
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({
              title: "Staff Engineer",
            }),
          },
        },
      );

      expect(result).toMatchObject({
        outcome: "succeeded",
        operationId: "55555555-5555-4555-8555-555555555555",
        value: {
          id: "11111111-1111-4111-8111-111111111111",
          title: "Staff Engineer",
          description: null,
          status: "draft",
          version: 1,
          createdAt: "2026-07-18T13:00:00.000Z",
          updatedAt: "2026-07-18T13:00:00.000Z",
          department: null,
          employmentType: null,
          seniority: null,
          headcount: null,
          responsibilities: null,
          requirements: null,
          niceToHaves: null,
          workMode: null,
          location: null,
          timezone: null,
          currency: null,
          salaryMin: null,
          salaryMax: null,
          payPeriod: null,
          benefitsSummary: null,
          businessJustification: null,
          targetHireDate: null,
          costCenter: null,
          hiringManagerName: null,
          backupRecruiterNote: null,
          screeningQuestions: [],
          jobSections: {
            hiring_process: { status: "complete", missingFields: [] },
            evaluation_rubric: {
              status: "incomplete",
              missingFields: ["criteria"],
            },
            candidate_form: {
              status: "complete",
              missingFields: [],
            },
          },
          hiringProcess: {
            stages: [
              {
                id: "22222222-2222-4222-8222-222222222222",
                name: "Triagem",
                position: 0,
              },
              {
                id: "33333333-3333-4333-8333-333333333333",
                name: "Entrevista",
                position: 1,
              },
              {
                id: "44444444-4444-4444-8444-444444444444",
                name: "Oferta",
                position: 2,
              },
            ],
          },
          evaluationRubric: {
            stages: [],
          },
        },
      });
      if (result.outcome !== "succeeded") {
        throw new Error("expected createJob success");
      }
      if (!isJobRepresentation(result.value)) {
        throw new Error("expected JobRepresentation");
      }
      expect(result.value.jobSections.basics).toMatchObject({
        status: "incomplete",
      });
      expect(result.value.jobSections.basics.missingFields).toEqual(
        expect.arrayContaining([
          "department",
          "employmentType",
          "seniority",
          "headcount",
        ]),
      );
      expect(result.value.jobSections.basics.missingFields).not.toContain(
        "title",
      );

      const audit = await harness.findAuditEntry(
        "55555555-5555-4555-8555-555555555555",
      );
      expect(audit).toEqual({
        operationName: "createJob",
        result: "succeeded",
        actorId: recruiter.id,
        delegatedRecruiterId: null,
        correlationId,
        causationId: null,
        resourceIds: ["11111111-1111-4111-8111-111111111111"],
      });
    } finally {
      await cleanup();
    }
  });

  run("replays an exact idempotent createJob without a new audit entry", async () => {
    const { harness, cleanup } = await create();
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const idempotency = {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({
          title: "Platform Engineer",
        }),
      };
      const context = {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency,
      };
      const command = {
        type: "createJob" as const,
        title: "Platform Engineer",
      };

      const first = await harness.application.execute(command, context);
      expect(first.outcome).toBe("succeeded");
      const auditsAfterFirst = await harness.countAuditEntries();

      const second = await harness.application.execute(command, {
        ...context,
        correlationId: randomUUID(),
      });

      expect(second).toEqual({
        outcome: "replayed",
        operationId: first.outcome === "succeeded" ? first.operationId : "",
        value: first.outcome === "succeeded" ? first.value : undefined,
      });
      await expect(harness.countAuditEntries()).resolves.toBe(auditsAfterFirst);

      const listed = await harness.application.query(
        { type: "listJobs" },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(listed).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [
            {
              id:
                first.outcome === "succeeded" || first.outcome === "replayed"
                  ? first.value.id
                  : "",
            },
          ],
          page: { nextCursor: null },
        },
      });
    } finally {
      await cleanup();
    }
  });

  run("rejects reused idempotency keys with a different fingerprint", async () => {
    const { harness, cleanup } = await create();
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const key = `key-${randomUUID()}`;

      await harness.application.execute(
        {
          type: "createJob",
          title: "First title",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key,
            fingerprint: fingerprintFor({ title: "First title" }),
          },
        },
      );

      const reused = await harness.application.execute(
        {
          type: "createJob",
          title: "Second title",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key,
            fingerprint: fingerprintFor({ title: "Second title" }),
          },
        },
      );

      expect(reused).toEqual({
        outcome: "rejected",
        code: "idempotency_key_reuse",
      });
    } finally {
      await cleanup();
    }
  });

  run("rejects concurrent idempotent attempts distinctly", async () => {
    const { harness, cleanup } = await create();
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const key = `key-${randomUUID()}`;
      const fingerprint = fingerprintFor({ title: "Concurrent" });

      await harness.withIdempotencyLockHeld(
        { actorId: recruiter.id, key, fingerprint },
        async () => {
          const concurrent = await harness.application.execute(
            {
              type: "createJob",
              title: "Concurrent",
            },
            {
              actor: recruiter,
              correlationId: randomUUID(),
              idempotency: { key, fingerprint },
            },
          );

          expect(concurrent).toEqual({
            outcome: "rejected",
            code: "idempotency_in_progress",
          });
        },
      );
    } finally {
      await cleanup();
    }
  });

  run("persists only an audit entry for an expected createJob rejection", async () => {
    const { harness, cleanup } = await create();
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const correlationId = randomUUID();
      const result = await harness.application.execute(
        {
          type: "createJob",
          title: "   ",
        },
        {
          actor: recruiter,
          correlationId,
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ title: "   " }),
          },
        },
      );

      expect(result.outcome).toBe("rejected");
      if (result.outcome !== "rejected" || result.operationId === undefined) {
        throw new Error("expected rejected createJob with operationId");
      }
      expect(result.code).toBe("invalid_input");
      expect(result.operationId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );

      const audit = await harness.findAuditEntry(result.operationId);
      expect(audit).toEqual({
        operationName: "createJob",
        result: "rejected",
        actorId: recruiter.id,
        delegatedRecruiterId: null,
        correlationId,
        causationId: null,
        resourceIds: [],
      });

      const listed = await harness.application.query(
        { type: "listJobs" },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(listed).toEqual({
        outcome: "succeeded",
        value: { data: [], page: { nextCursor: null } },
      });
    } finally {
      await cleanup();
    }
  });

  run("audits an authorization rejection with Operation ID and no Job", async () => {
    const { harness, cleanup } = await create();
    try {
      const automation = await harness.provisionActor({
        type: "automation",
        displayName: "Indexer Bot",
        active: true,
        token: `token-${randomUUID()}`,
        allowedOperations: [],
      });
      const correlationId = randomUUID();

      const result = await harness.application.execute(
        {
          type: "createJob",
          title: "Blocked",
        },
        {
          actor: automation,
          correlationId,
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ title: "Blocked" }),
          },
        },
      );

      expect(result.outcome).toBe("rejected");
      if (result.outcome !== "rejected" || result.operationId === undefined) {
        throw new Error("expected rejected createJob with operationId");
      }
      expect(result.code).toBe("operation_not_allowed");

      const audit = await harness.findAuditEntry(result.operationId);
      expect(audit).toEqual({
        operationName: "createJob",
        result: "rejected",
        actorId: automation.id,
        delegatedRecruiterId: null,
        correlationId,
        causationId: null,
        resourceIds: [],
      });

      const listed = await harness.application.query(
        { type: "listJobs" },
        {
          actor: await harness.provisionActor({
            type: "recruiter",
            displayName: "Ada Recruiter",
            active: true,
            token: `token-${randomUUID()}`,
          }),
          correlationId: randomUUID(),
        },
      );
      expect(listed).toEqual({
        outcome: "succeeded",
        value: { data: [], page: { nextCursor: null } },
      });
    } finally {
      await cleanup();
    }
  });

  run("rolls back Job and audit when persistence fails mid-command", async () => {
    const collidingJobId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    let nextId = 0;
    const ids = [
      collidingJobId,
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
      collidingJobId,
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ];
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

      const first = await harness.application.execute(
        {
          type: "createJob",
          title: "Original",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ title: "Original" }),
          },
        },
      );
      expect(first.outcome).toBe("succeeded");
      const auditsAfterFirst = await harness.countAuditEntries();

      await expect(
        harness.application.execute(
          {
            type: "createJob",
            title: "Collision",
          },
          {
            actor: recruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor({ title: "Collision" }),
            },
          },
        ),
      ).rejects.toThrow();

      await expect(harness.countAuditEntries()).resolves.toBe(auditsAfterFirst);
      const listed = await harness.application.query(
        { type: "listJobs" },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(listed).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [
            {
              id:
                first.outcome === "succeeded" || first.outcome === "replayed"
                  ? first.value.id
                  : "",
            },
          ],
          page: { nextCursor: null },
        },
      });
    } finally {
      await cleanup();
    }
  });
});
