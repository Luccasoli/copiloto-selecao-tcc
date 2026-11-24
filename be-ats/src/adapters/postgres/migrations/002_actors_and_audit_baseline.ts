import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("actors")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("type", "text", (column) =>
      column.notNull().check(sql`type in ('recruiter', 'automation')`),
    )
    .addColumn("display_name", "text", (column) => column.notNull())
    .addColumn("active", "boolean", (column) => column.notNull())
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .execute();

  await database.schema
    .createTable("actor_token_hashes")
    .addColumn("token_hash", "text", (column) => column.primaryKey())
    .addColumn("actor_id", "uuid", (column) =>
      column.notNull().references("actors.id"),
    )
    .execute();

  await database.schema
    .createIndex("actor_token_hashes_actor_id_idx")
    .on("actor_token_hashes")
    .column("actor_id")
    .execute();

  await database.schema
    .createTable("automation_allowed_operations")
    .addColumn("actor_id", "uuid", (column) =>
      column.notNull().references("actors.id"),
    )
    .addColumn("operation_name", "text", (column) => column.notNull())
    .addPrimaryKeyConstraint("automation_allowed_operations_pkey", [
      "actor_id",
      "operation_name",
    ])
    .execute();

  await database.schema
    .createTable("audit_entries")
    .addColumn("operation_id", "uuid", (column) => column.primaryKey())
    .addColumn("occurred_at", "timestamptz", (column) => column.notNull())
    .execute();

  await sql`
    update ats_runtime
    set schema_version = ${"002_actors_and_audit_baseline"}
  `.execute(database);
}
