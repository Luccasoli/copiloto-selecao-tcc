import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    alter table applications
      add column screening_answers jsonb not null default '[]'::jsonb
  `.execute(database);

  await sql`
    update ats_runtime
    set schema_version = ${"018_application_screening_answers"}
  `.execute(database);
}
