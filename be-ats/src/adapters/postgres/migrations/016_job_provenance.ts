import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    alter table jobs
      add column sourced_from_template_id uuid,
      add column sourced_from_job_id uuid
  `.execute(database);

  await sql`
    update ats_runtime
    set schema_version = ${"016_job_provenance"}
  `.execute(database);
}
