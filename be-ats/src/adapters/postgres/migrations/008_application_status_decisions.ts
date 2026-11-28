import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    alter table application_decisions
      drop constraint application_decisions_kind_check
  `.execute(database);

  await sql`
    alter table application_decisions
      add constraint application_decisions_kind_check
      check (kind in ('stage_move', 'hire', 'reject', 'withdraw', 'reopen'))
  `.execute(database);

  await sql`
    alter table application_decisions
      drop constraint application_decisions_justification_not_blank
  `.execute(database);

  await sql`
    alter table application_decisions
      add constraint application_decisions_justification_rule
      check (
        kind = 'withdraw'
        or length(trim(justification)) > 0
      )
  `.execute(database);

  await sql`
    alter table application_decisions
      drop constraint application_decisions_stage_move_has_transition
  `.execute(database);

  await sql`
    alter table application_decisions
      add constraint application_decisions_transition_presence
      check (
        (kind = 'stage_move' and stage_transition_id is not null)
        or (kind <> 'stage_move' and stage_transition_id is null)
      )
  `.execute(database);

  await sql`
    update ats_runtime
    set schema_version = ${"008_application_status_decisions"}
    where id = 1
  `.execute(database);
}
