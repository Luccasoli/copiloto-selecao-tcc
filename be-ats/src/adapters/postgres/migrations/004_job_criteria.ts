import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    alter table stages
      add constraint stages_job_id_id_unique unique (job_id, id)
  `.execute(database);

  await database.schema
    .createTable("criteria")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("job_id", "uuid", (column) =>
      column.notNull().references("jobs.id"),
    )
    .addColumn("stage_id", "uuid", (column) => column.notNull())
    .addColumn("name", "text", (column) => column.notNull())
    .addColumn("normalized_name", "text", (column) => column.notNull())
    .addColumn("description", "text", (column) => column.notNull())
    .addColumn("position", "integer", (column) => column.notNull())
    .addUniqueConstraint("criteria_stage_id_position_unique", [
      "stage_id",
      "position",
    ])
    .addUniqueConstraint("criteria_stage_id_normalized_name_unique", [
      "stage_id",
      "normalized_name",
    ])
    .addForeignKeyConstraint(
      "criteria_job_id_stage_id_fkey",
      ["job_id", "stage_id"],
      "stages",
      ["job_id", "id"],
    )
    .execute();

  await database.schema
    .createIndex("criteria_job_id_idx")
    .on("criteria")
    .column("job_id")
    .execute();

  await database.schema
    .createIndex("criteria_stage_id_idx")
    .on("criteria")
    .column("stage_id")
    .execute();

  await sql`
    update ats_runtime
    set schema_version = ${"004_job_criteria"}
  `.execute(database);
}
