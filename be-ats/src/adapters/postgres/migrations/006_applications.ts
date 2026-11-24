import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("applications")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("candidate_id", "uuid", (column) =>
      column.notNull().references("candidates.id"),
    )
    .addColumn("job_id", "uuid", (column) =>
      column.notNull().references("jobs.id"),
    )
    .addColumn("current_stage_id", "uuid", (column) => column.notNull())
    .addColumn("resume_snapshot", "text", (column) => column.notNull())
    .addColumn("status", "text", (column) => column.notNull())
    .addColumn("version", "integer", (column) => column.notNull())
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .addColumn("updated_at", "timestamptz", (column) => column.notNull())
    .addUniqueConstraint("applications_candidate_job_unique", [
      "candidate_id",
      "job_id",
    ])
    .addCheckConstraint(
      "applications_status_check",
      sql`status in ('active', 'hired', 'rejected', 'withdrawn')`,
    )
    .addCheckConstraint(
      "applications_resume_snapshot_not_blank",
      sql`length(trim(resume_snapshot)) > 0`,
    )
    .execute();

  await sql`
    alter table applications
      add constraint applications_current_stage_job_fk
      foreign key (job_id, current_stage_id)
      references stages (job_id, id)
  `.execute(database);

  await database.schema
    .createIndex("applications_job_id_idx")
    .on("applications")
    .column("job_id")
    .execute();

  await database.schema
    .createIndex("applications_candidate_id_idx")
    .on("applications")
    .column("candidate_id")
    .execute();

  await database.schema
    .createIndex("applications_created_at_id_idx")
    .on("applications")
    .columns(["created_at", "id"])
    .execute();

  await sql`
    update ats_runtime
    set schema_version = ${"006_applications"}
    where id = 1
  `.execute(database);
}
