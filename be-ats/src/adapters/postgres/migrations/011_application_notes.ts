import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("application_notes")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("application_id", "uuid", (column) =>
      column.notNull().references("applications.id"),
    )
    .addColumn("job_id", "uuid", (column) =>
      column.notNull().references("jobs.id"),
    )
    .addColumn("stage_id", "uuid")
    .addColumn("actor_id", "uuid", (column) =>
      column.notNull().references("actors.id"),
    )
    .addColumn("text", "text", (column) => column.notNull())
    .addColumn("recorded_at", "timestamptz", (column) => column.notNull())
    .addCheckConstraint(
      "application_notes_text_not_blank",
      sql`length(trim(text)) > 0`,
    )
    .execute();

  await sql`
    alter table application_notes
      add constraint application_notes_stage_fk
      foreign key (job_id, stage_id)
      references stages (job_id, id)
  `.execute(database);

  await sql`
    alter table application_notes
      add constraint application_notes_application_job_fk
      foreign key (application_id, job_id)
      references applications (id, job_id)
  `.execute(database);

  await sql`
    alter table application_notes
      add constraint application_notes_id_application_unique
      unique (id, application_id)
  `.execute(database);

  await database.schema
    .createIndex("application_notes_application_id_recorded_at_idx")
    .on("application_notes")
    .columns(["application_id", "recorded_at"])
    .execute();

  await sql`
    update ats_runtime
    set schema_version = ${"011_application_notes"}
    where id = 1
  `.execute(database);
}
