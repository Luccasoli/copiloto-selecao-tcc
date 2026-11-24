import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import type { AtsApplication } from "../../src/application/ats-application.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { TransactionManager } from "../../src/application/persistence/unit-of-work.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";
import { completeStoredDraftJob } from "../support/complete-job.js";

interface ListHarness {
  application: AtsApplication;
  transactions: TransactionManager;
  provisionActor(input: ProvisionActorInput): Promise<Actor>;
  countAuditEntries(): Promise<number>;
  renameActor(actorId: string, displayName: string): Promise<void>;
  deactivateActor(actorId: string): Promise<void>;
}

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
      harness: ListHarness;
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
      harness: ListHarness;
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
])("listAuditEntries query on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("lists succeeded and rejected entries with filters, pagination, actor stability, and no query audit", async () => {
    let clock = new Date("2026-07-18T10:00:00.000Z");
    const { harness, cleanup } = await create({
      now: () => clock,
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const other = await harness.provisionActor({
        type: "recruiter",
        displayName: "Grace Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      async function execute(
        command: Parameters<AtsApplication["execute"]>[0],
        actor: Actor = recruiter,
        correlationId = randomUUID(),
      ) {
        const result = await harness.application.execute(command, {
          actor,
          correlationId,
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor(command),
          },
        });
        return result;
      }

      clock = new Date("2026-07-18T10:00:00.000Z");
      const correlationA = randomUUID();
      const createdA = await execute(
        {
          type: "createJob",
          title: "Job A",
        },
        recruiter,
        correlationA,
      );
      if (createdA.outcome !== "succeeded") {
        throw new Error("expected createJob A success");
      }
      const jobAId = createdA.value.id;
      const opA = createdA.operationId;

      clock = new Date("2026-07-18T11:00:00.000Z");
      const createdB = await execute({
        type: "createJob",
        title: "Job B",
      });
      if (createdB.outcome !== "succeeded") {
        throw new Error("expected createJob B success");
      }
      const jobBId = createdB.value.id;
      const opB = createdB.operationId;

      clock = new Date("2026-07-18T12:00:00.000Z");
      const rejected = await execute(
        {
          type: "openJob",
          jobId: jobAId,
          expectedVersion: 99,
        },
        other,
      );
      if (rejected.outcome !== "rejected" || rejected.operationId === undefined) {
        throw new Error("expected openJob rejection with operationId");
      }
      const opRejected = rejected.operationId;

      clock = new Date("2026-07-18T13:00:00.000Z");
      await completeStoredDraftJob({
        transactions: harness.transactions,
        jobId: jobBId,
      });
      const opened = await execute({
        type: "openJob",
        jobId: jobBId,
        expectedVersion: 1,
      });
      if (opened.outcome !== "succeeded") {
        throw new Error("expected openJob success");
      }
      const opOpened = opened.operationId;

      const auditsBefore = await harness.countAuditEntries();

      const firstPage = await harness.application.query(
        { type: "listAuditEntries", limit: 2 },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(firstPage).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ operationId: opOpened }, { operationId: opRejected }],
        },
      });
      if (firstPage.outcome !== "succeeded") {
        throw new Error("expected listAuditEntries success");
      }
      if (!("page" in firstPage.value) || !("data" in firstPage.value)) {
        throw new Error("expected Audit list page");
      }
      expect(firstPage.value.page.nextCursor).not.toBeNull();
      expect(firstPage.value).not.toHaveProperty("total");

      const openedEntry = firstPage.value.data[0];
      if (openedEntry === undefined || !("operationName" in openedEntry)) {
        throw new Error("expected Audit Entry representation");
      }
      expect(openedEntry).toMatchObject({
        operationId: opOpened,
        operationName: "openJob",
        operationVersion: 1,
        actorId: recruiter.id,
        delegatedRecruiterId: null,
        result: "succeeded",
        rejectionCode: null,
        resources: [{ resourceType: "job", resourceId: jobBId }],
        payload: {
          schemaName: "openJob",
          schemaVersion: 1,
        },
      });
      expect(openedEntry.occurredAt).toBe("2026-07-18T13:00:00.000Z");
      expect(typeof openedEntry.correlationId).toBe("string");
      expect(openedEntry).toHaveProperty("causationId");

      const rejectedEntry = firstPage.value.data[1];
      if (rejectedEntry === undefined || !("operationName" in rejectedEntry)) {
        throw new Error("expected Audit Entry representation");
      }
      expect(rejectedEntry).toMatchObject({
        operationId: opRejected,
        operationName: "openJob",
        actorId: other.id,
        result: "rejected",
        rejectionCode: "version_conflict",
        resources: [{ resourceType: "job", resourceId: jobAId }],
      });

      const nextCursor = firstPage.value.page.nextCursor;
      if (nextCursor === null) {
        throw new Error("expected next cursor");
      }

      const secondPage = await harness.application.query(
        {
          type: "listAuditEntries",
          limit: 2,
          cursor: nextCursor,
        },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(secondPage).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ operationId: opB }, { operationId: opA }],
          page: { nextCursor: null },
        },
      });

      expect(
        await harness.application.query(
          { type: "listAuditEntries", result: "rejected", limit: 10 },
          { actor: recruiter, correlationId: randomUUID() },
        ),
      ).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ operationId: opRejected }],
          page: { nextCursor: null },
        },
      });

      expect(
        await harness.application.query(
          {
            type: "listAuditEntries",
            actorId: other.id,
            limit: 10,
          },
          { actor: recruiter, correlationId: randomUUID() },
        ),
      ).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ operationId: opRejected }],
          page: { nextCursor: null },
        },
      });

      expect(
        await harness.application.query(
          {
            type: "listAuditEntries",
            actorType: "recruiter",
            operationName: "createJob",
            limit: 10,
          },
          { actor: recruiter, correlationId: randomUUID() },
        ),
      ).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ operationId: opB }, { operationId: opA }],
          page: { nextCursor: null },
        },
      });

      expect(
        await harness.application.query(
          {
            type: "listAuditEntries",
            resourceType: "job",
            resourceId: jobAId,
            limit: 10,
          },
          { actor: recruiter, correlationId: randomUUID() },
        ),
      ).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ operationId: opRejected }, { operationId: opA }],
          page: { nextCursor: null },
        },
      });

      expect(
        await harness.application.query(
          {
            type: "listAuditEntries",
            correlationId: correlationA,
            limit: 10,
          },
          { actor: recruiter, correlationId: randomUUID() },
        ),
      ).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ operationId: opA }],
          page: { nextCursor: null },
        },
      });

      expect(
        await harness.application.query(
          {
            type: "listAuditEntries",
            occurredFrom: "2026-07-18T11:00:00.000Z",
            occurredTo: "2026-07-18T12:00:00.000Z",
            limit: 10,
          },
          { actor: recruiter, correlationId: randomUUID() },
        ),
      ).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ operationId: opRejected }, { operationId: opB }],
          page: { nextCursor: null },
        },
      });

      expect(
        await harness.application.query(
          {
            type: "listAuditEntries",
            result: "succeeded",
            limit: 2,
            cursor: nextCursor,
          },
          { actor: recruiter, correlationId: randomUUID() },
        ),
      ).toEqual({
        outcome: "rejected",
        code: "invalid_cursor",
      });

      expect(
        await harness.application.query(
          { type: "listAuditEntries", limit: 0 },
          { actor: recruiter, correlationId: randomUUID() },
        ),
      ).toEqual({
        outcome: "rejected",
        code: "invalid_input",
      });

      await harness.renameActor(recruiter.id, "Ada Renamed");
      await harness.deactivateActor(other.id);

      expect(
        await harness.application.query(
          {
            type: "listAuditEntries",
            actorId: recruiter.id,
            operationName: "createJob",
            limit: 10,
          },
          { actor: recruiter, correlationId: randomUUID() },
        ),
      ).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ operationId: opB }, { operationId: opA }],
        },
      });

      expect(
        await harness.application.query(
          {
            type: "listAuditEntries",
            actorId: other.id,
            limit: 10,
          },
          { actor: recruiter, correlationId: randomUUID() },
        ),
      ).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ operationId: opRejected, actorId: other.id }],
        },
      });

      expect(await harness.countAuditEntries()).toBe(auditsBefore);

      const automation = await harness.provisionActor({
        type: "automation",
        displayName: "Audit Bot",
        active: true,
        token: `token-${randomUUID()}`,
        allowedOperations: [],
      });
      expect(
        await harness.application.query(
          { type: "listAuditEntries" },
          { actor: automation, correlationId: randomUUID() },
        ),
      ).toEqual({
        outcome: "rejected",
        code: "operation_not_allowed",
      });

      const allowed = await harness.provisionActor({
        type: "automation",
        displayName: "Allowed Audit Bot",
        active: true,
        token: `token-${randomUUID()}`,
        allowedOperations: ["listAuditEntries"],
      });
      expect(
        await harness.application.query(
          { type: "listAuditEntries", result: "rejected", limit: 10 },
          { actor: allowed, correlationId: randomUUID() },
        ),
      ).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ operationId: opRejected }],
          page: { nextCursor: null },
        },
      });
    } finally {
      await cleanup();
    }
  });
});
