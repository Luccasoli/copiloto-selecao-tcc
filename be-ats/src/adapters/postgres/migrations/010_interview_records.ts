import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("interview_records")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("application_id", "uuid", (column) =>
      column.notNull().references("applications.id"),
    )
    .addColumn("job_id", "uuid", (column) =>
      column.notNull().references("jobs.id"),
    )
    .addColumn("stage_id", "uuid", (column) => column.notNull())
    .addColumn("actor_id", "uuid", (column) =>
      column.notNull().references("actors.id"),
    )
    .addColumn("summary", "text", (column) => column.notNull())
    .addColumn("occurred_at", "timestamptz", (column) => column.notNull())
    .addColumn("recorded_at", "timestamptz", (column) => column.notNull())
    .addCheckConstraint(
      "interview_records_summary_not_blank",
      sql`length(trim(summary)) > 0`,
    )
    .execute();

  await sql`
    alter table interview_records
      add constraint interview_records_stage_fk
      foreign key (job_id, stage_id)
      references stages (job_id, id)
  `.execute(database);

  await sql`
    alter table interview_records
      add constraint interview_records_application_job_fk
      foreign key (application_id, job_id)
      references applications (id, job_id)
  `.execute(database);

  await sql`
    alter table interview_records
      add constraint interview_records_id_application_unique
      unique (id, application_id)
  `.execute(database);

  await database.schema
    .createIndex("interview_records_application_id_recorded_at_idx")
    .on("interview_records")
    .columns(["application_id", "recorded_at"])
    .execute();

  await database.schema
    .createTable("interview_participant_snapshots")
    .addColumn("interview_record_id", "uuid", (column) =>
      column.notNull().references("interview_records.id"),
    )
    .addColumn("position", "integer", (column) => column.notNull())
    .addColumn("name", "text", (column) => column.notNull())
    .addColumn("role", "text", (column) => column.notNull())
    .addColumn("actor_id", "uuid", (column) => column.references("actors.id"))
    .addPrimaryKeyConstraint("interview_participant_snapshots_pk", [
      "interview_record_id",
      "position",
    ])
    .addCheckConstraint(
      "interview_participant_snapshots_name_not_blank",
      sql`length(trim(name)) > 0`,
    )
    .addCheckConstraint(
      "interview_participant_snapshots_role_check",
      sql`role in ('candidate', 'interviewer', 'other')`,
    )
    .addCheckConstraint(
      "interview_participant_snapshots_position_check",
      sql`position >= 0`,
    )
    .execute();

  await sql`
    update ats_runtime
    set schema_version = ${"010_interview_records"}
    where id = 1
  `.execute(database);
}
