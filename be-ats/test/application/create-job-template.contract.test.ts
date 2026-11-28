import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import {
  isJobTemplateRepresentation,
  type AtsApplication,
} from "../../src/application/ats-application.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";

interface CreateJobTemplateHarness {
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
      harness: CreateJobTemplateHarness;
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
      harness: CreateJobTemplateHarness;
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
])("createJobTemplate on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("creates a Job Template with catalog name and empty sections via execute", async () => {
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
          type: "createJobTemplate",
          name: "Staff Engineer Blueprint",
        },
        {
          actor: recruiter,
          correlationId,
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({
              name: "Staff Engineer Blueprint",
            }),
          },
        },
      );

      expect(result).toMatchObject({
        outcome: "succeeded",
        operationId: "22222222-2222-4222-8222-222222222222",
        value: {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Staff Engineer Blueprint",
          version: 1,
          createdAt: "2026-07-18T13:00:00.000Z",
          updatedAt: "2026-07-18T13:00:00.000Z",
          title: null,
          description: null,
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
          hiringProcess: { stages: [] },
          evaluationRubric: { stages: [] },
        },
      });
      if (result.outcome !== "succeeded") {
        throw new Error("expected createJobTemplate success");
      }
      if (!isJobTemplateRepresentation(result.value)) {
        throw new Error("expected JobTemplateRepresentation");
      }
      expect(result.value).not.toHaveProperty("status");
      expect(result.value.jobSections.hiring_process).toMatchObject({
        status: "incomplete",
      });
      expect(result.value.jobSections.evaluation_rubric).toMatchObject({
        status: "incomplete",
      });
      expect(result.value.jobSections.candidate_form).toMatchObject({
        status: "complete",
      });

      const audit = await harness.findAuditEntry(
        "22222222-2222-4222-8222-222222222222",
      );
      expect(audit).toEqual({
        operationName: "createJobTemplate",
        result: "succeeded",
        actorId: recruiter.id,
        delegatedRecruiterId: null,
        correlationId,
        causationId: null,
        resourceIds: ["11111111-1111-4111-8111-111111111111"],
      });

      const got = await harness.application.query(
        {
          type: "getJobTemplate",
          templateId: "11111111-1111-4111-8111-111111111111",
        },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(got).toMatchObject({
        outcome: "succeeded",
        value: {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Staff Engineer Blueprint",
          hiringProcess: { stages: [] },
        },
      });
      if (got.outcome !== "succeeded") {
        throw new Error("expected getJobTemplate success");
      }
      expect(got.value).not.toHaveProperty("status");

      const listed = await harness.application.query(
        { type: "listJobTemplates" },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(listed).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              name: "Staff Engineer Blueprint",
            },
          ],
          page: { nextCursor: null },
        },
      });
    } finally {
      await cleanup();
    }
  });

  run("rejects a blank catalog name without persisting a template", async () => {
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
          type: "createJobTemplate",
          name: "   ",
        },
        {
          actor: recruiter,
          correlationId,
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ name: "   " }),
          },
        },
      );

      expect(result.outcome).toBe("rejected");
      if (result.outcome !== "rejected" || result.operationId === undefined) {
        throw new Error("expected rejected createJobTemplate with operationId");
      }
      expect(result.code).toBe("invalid_input");

      const audit = await harness.findAuditEntry(result.operationId);
      expect(audit).toEqual({
        operationName: "createJobTemplate",
        result: "rejected",
        actorId: recruiter.id,
        delegatedRecruiterId: null,
        correlationId,
        causationId: null,
        resourceIds: [],
      });

      const listed = await harness.application.query(
        { type: "listJobTemplates" },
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

  run("replays an exact idempotent createJobTemplate without a new audit entry", async () => {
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
          name: "Platform Engineer Blueprint",
        }),
      };
      const context = {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency,
      };
      const command = {
        type: "createJobTemplate" as const,
        name: "Platform Engineer Blueprint",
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
    } finally {
      await cleanup();
    }
  });

  run("audits an authorization rejection with Operation ID and no template", async () => {
    const { harness, cleanup } = await create();
    try {
      const automation = await harness.provisionActor({
        type: "automation",
        displayName: "Bot",
        active: true,
        token: `token-${randomUUID()}`,
        allowedOperations: [],
      });

      const correlationId = randomUUID();
      const result = await harness.application.execute(
        {
          type: "createJobTemplate",
          name: "Unauthorized Blueprint",
        },
        {
          actor: automation,
          correlationId,
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({
              name: "Unauthorized Blueprint",
            }),
          },
        },
      );

      expect(result.outcome).toBe("rejected");
      if (result.outcome !== "rejected" || result.operationId === undefined) {
        throw new Error("expected rejected createJobTemplate with operationId");
      }
      expect(result.code).toBe("operation_not_allowed");

      const audit = await harness.findAuditEntry(result.operationId);
      expect(audit).toEqual({
        operationName: "createJobTemplate",
        result: "rejected",
        actorId: automation.id,
        delegatedRecruiterId: null,
        correlationId,
        causationId: null,
        resourceIds: [],
      });

      const listed = await harness.application.query(
        { type: "listJobTemplates" },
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
});
