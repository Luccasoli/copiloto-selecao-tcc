import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createIndex("audit_entries_occurred_at_operation_id_idx")
    .on("audit_entries")
    .columns(["occurred_at", "operation_id"])
    .execute();

  await database.schema
    .createIndex("audit_entries_actor_id_occurred_at_operation_id_idx")
    .on("audit_entries")
    .columns(["actor_id", "occurred_at", "operation_id"])
    .execute();

  await database.schema
    .createIndex("audit_entries_operation_name_occurred_at_operation_id_idx")
    .on("audit_entries")
    .columns(["operation_name", "occurred_at", "operation_id"])
    .execute();

  await database.schema
    .createIndex("audit_entries_result_occurred_at_operation_id_idx")
    .on("audit_entries")
    .columns(["result", "occurred_at", "operation_id"])
    .execute();

  await database.schema
    .createIndex("audit_entries_correlation_id_occurred_at_operation_id_idx")
    .on("audit_entries")
    .columns(["correlation_id", "occurred_at", "operation_id"])
    .execute();

  await sql`
    update ats_runtime
    set schema_version = ${"013_audit_list_indexes"}
    where id = 1
  `.execute(database);
}
