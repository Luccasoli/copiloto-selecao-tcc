import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createIndex("applications_status_created_at_id_idx")
    .on("applications")
    .columns(["status", "created_at", "id"])
    .execute();

  await database.schema
    .createIndex("applications_current_stage_id_created_at_id_idx")
    .on("applications")
    .columns(["current_stage_id", "created_at", "id"])
    .execute();

  await sql`
    update ats_runtime
    set schema_version = ${"012_application_list_indexes"}
    where id = 1
  `.execute(database);
}
