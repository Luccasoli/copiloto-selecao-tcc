import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("jobs")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("title", "text", (column) => column.notNull())
    .addColumn("description", "text", (column) => column.notNull())
    .addColumn("status", "text", (column) =>
      column.notNull().check(sql`status in ('draft', 'open', 'closed')`),
    )
    .addColumn("version", "integer", (column) => column.notNull())
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .addColumn("updated_at", "timestamptz", (column) => column.notNull())
    .addColumn("configuration_frozen_at", "timestamptz")
    .execute();

  await database.schema
    .createTable("stages")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("job_id", "uuid", (column) =>
      column.notNull().references("jobs.id"),
    )
    .addColumn("name", "text", (column) => column.notNull())
    .addColumn("normalized_name", "text", (column) => column.notNull())
    .addColumn("position", "integer", (column) => column.notNull())
    .addUniqueConstraint("stages_job_id_position_unique", [
      "job_id",
      "position",
    ])
    .addUniqueConstraint("stages_job_id_normalized_name_unique", [
      "job_id",
      "normalized_name",
    ])
    .execute();

  await database.schema
    .createIndex("stages_job_id_idx")
    .on("stages")
    .column("job_id")
    .execute();

  await sql`
    alter table audit_entries
      add column operation_name text not null,
      add column operation_version integer not null,
      add column actor_id uuid not null references actors (id),
      add column delegated_recruiter_id uuid references actors (id),
      add column correlation_id uuid not null,
      add column causation_id uuid,
      add column result text not null check (result in ('succeeded', 'rejected')),
      add column rejection_code text,
      add column payload jsonb not null
  `.execute(database);

  await database.schema
    .createTable("audit_entry_resources")
    .addColumn("operation_id", "uuid", (column) =>
      column.notNull().references("audit_entries.operation_id"),
    )
    .addColumn("resource_type", "text", (column) => column.notNull())
    .addColumn("resource_id", "uuid", (column) => column.notNull())
    .addPrimaryKeyConstraint("audit_entry_resources_pkey", [
      "operation_id",
      "resource_type",
      "resource_id",
    ])
    .execute();

  await database.schema
    .createIndex("audit_entry_resources_resource_idx")
    .on("audit_entry_resources")
    .columns(["resource_type", "resource_id"])
    .execute();

  await database.schema
    .createTable("idempotency_records")
    .addColumn("actor_id", "uuid", (column) =>
      column.notNull().references("actors.id"),
    )
    .addColumn("idempotency_key", "text", (column) => column.notNull())
    .addColumn("fingerprint", "text", (column) => column.notNull())
    .addColumn("expires_at", "timestamptz", (column) => column.notNull())
    .addColumn("result_envelope", "jsonb", (column) => column.notNull())
    .addPrimaryKeyConstraint("idempotency_records_pkey", [
      "actor_id",
      "idempotency_key",
    ])
    .execute();

  await sql`
    update ats_runtime
    set schema_version = ${"003_jobs_audit_idempotency"}
  `.execute(database);
}
