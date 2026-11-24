import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import type { AtsApplication } from "../../src/application/ats-application.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";

interface ListHarness {
  application: AtsApplication;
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
    create: (): Promise<{
      harness: ListHarness;
      cleanup: () => Promise<void>;
    }> =>
      Promise.resolve({
        harness: createMemoryAtsHarness(),
        cleanup: () => Promise.resolve(),
      }),
  },
  {
    name: "postgres",
    create: async (): Promise<{
      harness: ListHarness;
      cleanup: () => Promise<void>;
    }> => {
      if (testDatabaseUrl === undefined) {
        throw new Error("TEST_DATABASE_URL is required for postgres suite");
      }

      const isolated = await createIsolatedPostgres(testDatabaseUrl);
      return {
        harness: createPostgresAtsHarness(isolated.database),
        cleanup: () => isolated.cleanup(),
      };
    },
  },
])("listJobTemplates query on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("returns a catalog projection with name, title, and jobSections", async () => {
    const { harness, cleanup } = await create();

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const created = await harness.application.execute(
        { type: "createJobTemplate", name: "Faculty Blueprint" },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ name: "Faculty Blueprint" }),
          },
        },
      );
      if (created.outcome !== "succeeded") {
        throw new Error("expected createJobTemplate success");
      }

      const listed = await harness.application.query(
        { type: "listJobTemplates", limit: 10 },
        { actor: recruiter, correlationId: randomUUID() },
      );

      expect(listed).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [
            {
              id: created.value.id,
              name: "Faculty Blueprint",
              title: null,
              department: null,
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
        throw new Error("expected listJobTemplates success");
      }
      if (!("page" in listed.value)) {
        throw new Error("expected Job Template list page");
      }
      const item = listed.value.data[0];
      if (item === undefined || !("jobSections" in item) || !("name" in item)) {
        throw new Error("expected Job Template catalog item");
      }
      expect(item).not.toHaveProperty("hiringProcess");
      expect(item).not.toHaveProperty("evaluationRubric");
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
