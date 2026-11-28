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
])("listJobs query on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("filters by status, paginates by creation and id descending, and binds cursors", async () => {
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

      const createTimes = [
        new Date("2026-07-18T10:00:00.000Z"),
        new Date("2026-07-18T11:00:00.000Z"),
        new Date("2026-07-18T12:00:00.000Z"),
        new Date("2026-07-18T13:00:00.000Z"),
      ];
      const jobIds: string[] = [];
      for (const [index, title] of ["A", "B", "C", "D"].entries()) {
        const createTime = createTimes[index];
        if (createTime === undefined) {
          throw new Error("expected create time");
        }
        clock = createTime;
        const created = await harness.application.execute(
          {
            type: "createJob",
            title: `Job ${title}`,
          },
          {
            actor: recruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor({ title }),
            },
          },
        );
        if (created.outcome !== "succeeded") {
          throw new Error("expected createJob success");
        }
        jobIds.push(created.value.id);
      }

      clock = new Date("2026-07-18T14:00:00.000Z");
      // Open the two newest (C, D) so status filter is meaningful.
      for (const jobId of [jobIds[2], jobIds[3]]) {
        if (jobId === undefined) {
          throw new Error("expected job id");
        }
        await completeStoredDraftJob({
          transactions: harness.transactions,
          jobId,
        });
        const opened = await harness.application.execute(
          {
            type: "openJob",
            jobId,
            expectedVersion: 1,
          },
          {
            actor: recruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor({ open: jobId }),
            },
          },
        );
        if (opened.outcome !== "succeeded") {
          throw new Error("expected openJob success");
        }
      }

      const firstPage = await harness.application.query(
        { type: "listJobs", limit: 2 },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(firstPage).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ id: jobIds[3] }, { id: jobIds[2] }],
        },
      });
      if (firstPage.outcome !== "succeeded") {
        throw new Error("expected listJobs success");
      }
      if (!("page" in firstPage.value)) {
        throw new Error("expected Job list page");
      }
      expect(firstPage.value.page.nextCursor).not.toBeNull();
      expect(firstPage.value).not.toHaveProperty("total");
      const nextCursor = firstPage.value.page.nextCursor;
      if (nextCursor === null) {
        throw new Error("expected next cursor");
      }

      const secondPage = await harness.application.query(
        {
          type: "listJobs",
          limit: 2,
          cursor: nextCursor,
        },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(secondPage).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ id: jobIds[1] }, { id: jobIds[0] }],
          page: { nextCursor: null },
        },
      });

      const openOnly = await harness.application.query(
        { type: "listJobs", status: "open", limit: 10 },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(openOnly).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ id: jobIds[3] }, { id: jobIds[2] }],
          page: { nextCursor: null },
        },
      });

      const mismatched = await harness.application.query(
        {
          type: "listJobs",
          status: "open",
          limit: 2,
          cursor: nextCursor,
        },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(mismatched).toEqual({
        outcome: "rejected",
        code: "invalid_cursor",
      });

      const badLimit = await harness.application.query(
        { type: "listJobs", limit: 0 },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(badLimit).toEqual({
        outcome: "rejected",
        code: "invalid_input",
      });

      const tooLarge = await harness.application.query(
        { type: "listJobs", limit: 101 },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(tooLarge).toEqual({
        outcome: "rejected",
        code: "invalid_input",
      });
    } finally {
      await cleanup();
    }
  });

  run("returns a catalog projection with title, status, department, and jobSections", async () => {
    const { harness, cleanup } = await create({
      now: () => new Date("2026-07-18T10:00:00.000Z"),
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const created = await harness.application.execute(
        { type: "createJob", title: "Assistant Professor" },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ title: "Assistant Professor" }),
          },
        },
      );
      if (created.outcome !== "succeeded") {
        throw new Error("expected createJob success");
      }

      const listed = await harness.application.query(
        { type: "listJobs", limit: 10 },
        { actor: recruiter, correlationId: randomUUID() },
      );

      expect(listed).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [
            {
              id: created.value.id,
              title: "Assistant Professor",
              status: "draft",
              department: null,
              applicationCount: 0,
              jobSections: {
                basics: {
                  status: "incomplete",
                },
              },
            },
          ],
          page: { nextCursor: null },
        },
      });
      if (listed.outcome !== "succeeded") {
        throw new Error("expected listJobs success");
      }
      if (!("page" in listed.value)) {
        throw new Error("expected Job list page");
      }
      const item = listed.value.data[0];
      if (
        item === undefined ||
        !("jobSections" in item) ||
        !("title" in item) ||
        !("applicationCount" in item)
      ) {
        throw new Error("expected Job catalog item");
      }
      expect(item.jobSections.basics.missingFields).toEqual(
        expect.arrayContaining(["department"]),
      );
      expect(item.applicationCount).toBe(0);
      expect(item).not.toHaveProperty("hiringProcess");
      expect(item).not.toHaveProperty("evaluationRubric");
      expect(item).not.toHaveProperty("screeningQuestions");
      expect(Object.keys(item.jobSections)).toEqual(
        expect.arrayContaining([
          "basics",
          "role_details",
          "hiring_process",
          "evaluation_rubric",
        ]),
      );
    } finally {
      await cleanup();
    }
  });
});
