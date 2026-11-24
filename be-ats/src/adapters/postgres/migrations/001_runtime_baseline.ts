import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("ats_runtime")
    .addColumn("id", "integer", (column) =>
      column.primaryKey().check(sql`id = 1`),
    )
    .addColumn("schema_version", "text", (column) => column.notNull())
    .addColumn("migrated_at", "timestamptz", (column) =>
      column.notNull().defaultTo(sql`current_timestamp`),
    )
    .execute();

  await sql`
    insert into ats_runtime (id, schema_version)
    values (1, ${"001_runtime_baseline"})
  `.execute(database);
}
