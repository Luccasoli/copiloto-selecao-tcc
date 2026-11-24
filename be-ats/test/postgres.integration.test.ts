import { randomUUID } from "node:crypto";

import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createPostgresDatabase,
} from "../src/adapters/postgres/database.js";
import { createPostgresAtsHarness } from "../src/adapters/postgres/harness.js";
import { migrateToLatest } from "../src/adapters/postgres/migrate.js";
import { PostgresReadinessProbe } from "../src/adapters/postgres/readiness.js";
import { hashToken } from "../src/application/actor-credentials.js";
import { createIsolatedPostgres } from "./support/isolated-postgres.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.runIf(testDatabaseUrl)("PostgreSQL runtime", () => {
  let cleanup: (() => Promise<void>) | undefined;

  afterAll(async () => {
    if (cleanup !== undefined) {
      await cleanup();
    }
  });

  it("is not ready until the full migration path is applied", async () => {
    if (testDatabaseUrl === undefined) {
      throw new Error("TEST_DATABASE_URL is required");
    }

    const schema = `test_${randomUUID().replaceAll("-", "")}`;
    const adminDatabase = createPostgresDatabase(testDatabaseUrl);
    await sql.raw(`create schema "${schema}"`).execute(adminDatabase);

    const isolatedUrl = new URL(testDatabaseUrl);
    isolatedUrl.searchParams.set(
      "options",
      `-csearch_path=${schema},public`,
    );
    const isolatedDatabase = createPostgresDatabase(isolatedUrl.toString());
    cleanup = async () => {
      await isolatedDatabase.destroy();
      await sql
        .raw(`drop schema if exists "${schema}" cascade`)
        .execute(adminDatabase);
      await adminDatabase.destroy();
    };

    const readiness = new PostgresReadinessProbe(isolatedDatabase);

    await expect(readiness.isReady()).resolves.toBe(false);

    await migrateToLatest(isolatedDatabase, { migrationTableSchema: schema });

    await expect(readiness.isReady()).resolves.toBe(true);
  });
});

describe.runIf(testDatabaseUrl)("PostgreSQL actor authentication", () => {
  let isolated: Awaited<ReturnType<typeof createIsolatedPostgres>>;

  beforeAll(async () => {
    if (testDatabaseUrl === undefined) {
      throw new Error("TEST_DATABASE_URL is required");
    }
    isolated = await createIsolatedPostgres(testDatabaseUrl);
  });

  afterAll(async () => {
    await isolated.cleanup();
  });

  it("stores only token hashes and authenticates active Actors [ATS-HTTP-009]", async () => {
    const harness = createPostgresAtsHarness(isolated.database);
    const token = `token-${randomUUID()}`;
    const actor = await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });

    await expect(harness.authenticate(token)).resolves.toEqual(actor);

    const stored = await isolated.database
      .selectFrom("actor_token_hashes")
      .selectAll()
      .execute();

    expect(stored).toEqual([
      {
        actor_id: actor.id,
        token_hash: hashToken(token),
      },
    ]);
    expect(stored[0]?.token_hash).not.toBe(token);
  });
});
