import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("evaluations")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("application_id", "uuid", (column) =>
      column.notNull().references("applications.id"),
    )
    .execute();

  await database.schema
    .createIndex("evaluations_application_id_idx")
    .on("evaluations")
    .column("application_id")
    .execute();

  await database.schema
    .createTable("stage_transitions")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("application_id", "uuid", (column) =>
      column.notNull().references("applications.id"),
    )
    .addColumn("job_id", "uuid", (column) =>
      column.notNull().references("jobs.id"),
    )
    .addColumn("from_stage_id", "uuid", (column) => column.notNull())
    .addColumn("to_stage_id", "uuid", (column) => column.notNull())
    .addColumn("actor_id", "uuid", (column) =>
      column.notNull().references("actors.id"),
    )
    .addColumn("occurred_at", "timestamptz", (column) => column.notNull())
    .addCheckConstraint(
      "stage_transitions_distinct_stages",
      sql`from_stage_id <> to_stage_id`,
    )
    .execute();

  await sql`
    alter table stage_transitions
      add constraint stage_transitions_from_stage_fk
      foreign key (job_id, from_stage_id)
      references stages (job_id, id)
  `.execute(database);

  await sql`
    alter table stage_transitions
      add constraint stage_transitions_to_stage_fk
      foreign key (job_id, to_stage_id)
      references stages (job_id, id)
  `.execute(database);

  await database.schema
    .createIndex("stage_transitions_application_id_occurred_at_idx")
    .on("stage_transitions")
    .columns(["application_id", "occurred_at"])
    .execute();

  await database.schema
    .createTable("application_decisions")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("application_id", "uuid", (column) =>
      column.notNull().references("applications.id"),
    )
    .addColumn("kind", "text", (column) => column.notNull())
    .addColumn("justification", "text", (column) => column.notNull())
    .addColumn("actor_id", "uuid", (column) =>
      column.notNull().references("actors.id"),
    )
    .addColumn("occurred_at", "timestamptz", (column) => column.notNull())
    .addColumn("stage_transition_id", "uuid", (column) =>
      column.references("stage_transitions.id"),
    )
    .addCheckConstraint(
      "application_decisions_kind_check",
      sql`kind in ('stage_move')`,
    )
    .addCheckConstraint(
      "application_decisions_justification_not_blank",
      sql`length(trim(justification)) > 0`,
    )
    .addCheckConstraint(
      "application_decisions_stage_move_has_transition",
      sql`stage_transition_id is not null`,
    )
    .execute();

  await database.schema
    .createIndex("application_decisions_application_id_occurred_at_idx")
    .on("application_decisions")
    .columns(["application_id", "occurred_at"])
    .execute();

  await database.schema
    .createTable("application_decision_cited_evaluations")
    .addColumn("decision_id", "uuid", (column) =>
      column.notNull().references("application_decisions.id"),
    )
    .addColumn("evaluation_id", "uuid", (column) =>
      column.notNull().references("evaluations.id"),
    )
    .addPrimaryKeyConstraint(
      "application_decision_cited_evaluations_pk",
      ["decision_id", "evaluation_id"],
    )
    .execute();

  await sql`
    update ats_runtime
    set schema_version = ${"007_stage_transitions_and_decisions"}
    where id = 1
  `.execute(database);
}
