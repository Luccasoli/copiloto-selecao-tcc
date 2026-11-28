import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { FileMigrationProvider, Migrator } from "kysely/migration";

import { loadRuntimeConfig } from "../../bootstrap/config.js";
import {
  createPostgresDatabase,
  type AtsDatabase,
} from "./database.js";

export async function migrateToLatest(
  database: AtsDatabase,
  options: { migrationTableSchema?: string } = {},
): Promise<void> {
  const migrator = new Migrator({
    db: database,
    ...(options.migrationTableSchema === undefined
      ? {}
      : { migrationTableSchema: options.migrationTableSchema }),
    provider: new FileMigrationProvider({
      fs,
      path,
      migrationFolder: fileURLToPath(new URL("./migrations", import.meta.url)),
    }),
  });

  const { error, results } = await migrator.migrateToLatest();

  for (const result of results ?? []) {
    if (result.status === "Success") {
      console.info(`Applied migration ${result.migrationName}`);
    }
  }

  if (error) {
    throw new Error("Database migration failed", { cause: error });
  }
}

async function run(): Promise<void> {
  const config = loadRuntimeConfig(process.env);
  const database = createPostgresDatabase(config.databaseUrl);

  try {
    await migrateToLatest(database);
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
    console.error("Migration failed", error);
    process.exitCode = 1;
  });
}
