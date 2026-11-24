import { pathToFileURL } from "node:url";

import { sql } from "kysely";

import { loadRuntimeConfig } from "../../bootstrap/config.js";
import { createPostgresDatabase, type AtsDatabase } from "./database.js";

/**
 * Destroys all application data in the connected disposable database.
 * This is the only supported destructive cleanup.
 */
export async function resetDatabase(database: AtsDatabase): Promise<void> {
  await sql.raw("drop schema if exists public cascade").execute(database);
  await sql.raw("create schema public").execute(database);
  await sql.raw("grant all on schema public to public").execute(database);
  await sql
    .raw("grant all on schema public to current_user")
    .execute(database);
}

async function run(): Promise<void> {
  const config = loadRuntimeConfig(process.env);
  const database = createPostgresDatabase(config.databaseUrl);

  try {
    await resetDatabase(database);
    console.info("Database reset completed (schema public recreated)");
  } finally {
    await database.destroy();
  }
}

const entryPoint = process.argv[1];
if (
  entryPoint !== undefined &&
  import.meta.url === pathToFileURL(entryPoint).href
) {
  run().catch((error: unknown) => {
    console.error("Database reset failed", error);
    process.exitCode = 1;
  });
}
