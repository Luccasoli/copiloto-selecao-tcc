import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import type { AtsApplication } from "../../src/application/ats-application.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";

interface AuthHarness {
  application: AtsApplication;
  provisionActor(input: ProvisionActorInput): Promise<Actor>;
}

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.each([
  {
    name: "memory",
    create: (): Promise<{
      harness: AuthHarness;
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
      harness: AuthHarness;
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
])("query authorization context on $name [ATS-HTTP-010]", ({ name, create }) => {
  const run = name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  let harness: AuthHarness;
  let cleanup: () => Promise<void> = () => Promise.resolve();

  beforeAll(async () => {
    if (name === "postgres" && testDatabaseUrl === undefined) {
      return;
    }
    ({ harness, cleanup } = await create());
  });

  afterAll(async () => {
    await cleanup();
  });

  run("lets an active Recruiter list jobs through query", async () => {
    const recruiter = await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: `token-${randomUUID()}`,
    });

    const result = await harness.application.query(
      { type: "listJobs" },
      {
        actor: recruiter,
        correlationId: randomUUID(),
      },
    );

    expect(result).toEqual({
      outcome: "succeeded",
      value: {
        data: [],
        page: { nextCursor: null },
      },
    });
  });

  run("rejects an automation when listJobs is absent from its allowlist", async () => {
    const automation = await harness.provisionActor({
      type: "automation",
      displayName: "Indexer Bot",
      active: true,
      token: `token-${randomUUID()}`,
      allowedOperations: [],
    });

    const result = await harness.application.query(
      { type: "listJobs" },
      {
        actor: automation,
        correlationId: randomUUID(),
      },
    );

    expect(result).toEqual({
      outcome: "rejected",
      code: "operation_not_allowed",
    });
  });

  run("lets an automation list jobs when the operation is allowlisted", async () => {
    const automation = await harness.provisionActor({
      type: "automation",
      displayName: "Indexer Bot",
      active: true,
      token: `token-${randomUUID()}`,
      allowedOperations: ["listJobs"],
    });

    const result = await harness.application.query(
      { type: "listJobs" },
      {
        actor: automation,
        correlationId: randomUUID(),
      },
    );

    expect(result).toEqual({
      outcome: "succeeded",
      value: {
        data: [],
        page: { nextCursor: null },
      },
    });
  });

  run("does not expand an automation allowlist when a delegated Recruiter is present [ATS-HTTP-011]", async () => {
    const recruiter = await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: `token-${randomUUID()}`,
    });
    const automation = await harness.provisionActor({
      type: "automation",
      displayName: "Indexer Bot",
      active: true,
      token: `token-${randomUUID()}`,
      allowedOperations: [],
    });

    const result = await harness.application.query(
      { type: "listJobs" },
      {
        actor: automation,
        delegatedRecruiterId: recruiter.id,
        correlationId: randomUUID(),
      },
    );

    expect(result).toEqual({
      outcome: "rejected",
      code: "operation_not_allowed",
    });
  });
});
