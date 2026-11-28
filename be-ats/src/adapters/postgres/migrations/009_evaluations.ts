import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    alter table applications
      add constraint applications_id_job_id_unique unique (id, job_id)
  `.execute(database);

  await sql`
    alter table criteria
      add constraint criteria_job_stage_id_unique unique (job_id, stage_id, id)
  `.execute(database);

  await database.schema
    .alterTable("evaluations")
    .addColumn("job_id", "uuid", (column) =>
      column.notNull().references("jobs.id"),
    )
    .execute();

  await database.schema
    .alterTable("evaluations")
    .addColumn("stage_id", "uuid", (column) => column.notNull())
    .execute();

  await database.schema
    .alterTable("evaluations")
    .addColumn("actor_id", "uuid", (column) =>
      column.notNull().references("actors.id"),
    )
    .execute();

  await database.schema
    .alterTable("evaluations")
    .addColumn("recommendation", "text", (column) => column.notNull())
    .execute();

  await database.schema
    .alterTable("evaluations")
    .addColumn("supersedes_evaluation_id", "uuid")
    .execute();

  await database.schema
    .alterTable("evaluations")
    .addColumn("recorded_at", "timestamptz", (column) => column.notNull())
    .execute();

  await sql`
    alter table evaluations
      add constraint evaluations_recommendation_check
      check (recommendation in ('strong_no', 'no', 'yes', 'strong_yes'))
  `.execute(database);

  await sql`
    alter table evaluations
      add constraint evaluations_stage_fk
      foreign key (job_id, stage_id)
      references stages (job_id, id)
  `.execute(database);

  await sql`
    alter table evaluations
      add constraint evaluations_application_job_fk
      foreign key (application_id, job_id)
      references applications (id, job_id)
  `.execute(database);

  await sql`
    alter table evaluations
      add constraint evaluations_supersedes_fk
      foreign key (supersedes_evaluation_id)
      references evaluations (id)
  `.execute(database);

  await sql`
    alter table evaluations
      add constraint evaluations_supersedes_unique
      unique (supersedes_evaluation_id)
  `.execute(database);

  await sql`
    alter table evaluations
      add constraint evaluations_id_job_stage_unique unique (id, job_id, stage_id)
  `.execute(database);

  await database.schema
    .createIndex("evaluations_application_id_recorded_at_idx")
    .on("evaluations")
    .columns(["application_id", "recorded_at"])
    .execute();

  await database.schema
    .createTable("evaluation_responses")
    .addColumn("evaluation_id", "uuid", (column) =>
      column.notNull().references("evaluations.id"),
    )
    .addColumn("criterion_id", "uuid", (column) => column.notNull())
    .addColumn("job_id", "uuid", (column) => column.notNull())
    .addColumn("stage_id", "uuid", (column) => column.notNull())
    .addColumn("score", "integer", (column) => column.notNull())
    .addColumn("evidence", "text", (column) => column.notNull())
    .addPrimaryKeyConstraint("evaluation_responses_pk", [
      "evaluation_id",
      "criterion_id",
    ])
    .addCheckConstraint(
      "evaluation_responses_score_check",
      sql`score >= 1 and score <= 5`,
    )
    .addCheckConstraint(
      "evaluation_responses_evidence_not_blank",
      sql`length(trim(evidence)) > 0`,
    )
    .execute();

  await sql`
    alter table evaluation_responses
      add constraint evaluation_responses_criterion_fk
      foreign key (job_id, stage_id, criterion_id)
      references criteria (job_id, stage_id, id)
  `.execute(database);

  await sql`
    alter table evaluation_responses
      add constraint evaluation_responses_evaluation_stage_fk
      foreign key (evaluation_id, job_id, stage_id)
      references evaluations (id, job_id, stage_id)
  `.execute(database);

  await sql`
    update ats_runtime
    set schema_version = ${"009_evaluations"}
    where id = 1
  `.execute(database);
}
