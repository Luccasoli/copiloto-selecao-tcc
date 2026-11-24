import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    alter table application_decisions
      drop constraint application_decisions_kind_check
  `.execute(database);

  await sql`
    alter table application_decisions
      add constraint application_decisions_kind_check
      check (kind in (
        'stage_move',
        'hire',
        'reject',
        'withdraw',
        'reopen',
        'screening_knockout'
      ))
  `.execute(database);

  await sql`
    update ats_runtime
    set schema_version = ${"019_screening_knockout_decision_kind"}
  `.execute(database);
}
