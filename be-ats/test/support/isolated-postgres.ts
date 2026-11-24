import { randomUUID } from "node:crypto";

import { sql } from "kysely";

import {
  createPostgresDatabase,
  type AtsDatabase,
} from "../../src/adapters/postgres/database.js";
import { migrateToLatest } from "../../src/adapters/postgres/migrate.js";

export interface IsolatedPostgres {
  database: AtsDatabase;
  schema: string;
  cleanup(): Promise<void>;
}

export async function createIsolatedPostgres(
  connectionString: string,
): Promise<IsolatedPostgres> {
  const schema = `test_${randomUUID().replaceAll("-", "")}`;
  const adminDatabase = createPostgresDatabase(connectionString);
  try {
    await sql.raw(`create schema "${schema}"`).execute(adminDatabase);

    const isolatedUrl = new URL(connectionString);
    isolatedUrl.searchParams.set(
      "options",
      `-csearch_path=${schema},public`,
    );
    const database = createPostgresDatabase(isolatedUrl.toString());
    await migrateToLatest(database, { migrationTableSchema: schema });

    return {
      database,
      schema,
      async cleanup() {
        await database.destroy();
        await sql
          .raw(`drop schema if exists "${schema}" cascade`)
          .execute(adminDatabase);
        await adminDatabase.destroy();
      },
    };
  } catch (error) {
    await sql
      .raw(`drop schema if exists "${schema}" cascade`)
      .execute(adminDatabase)
      .catch(() => undefined);
    await adminDatabase.destroy();
    throw error;
  }
}
