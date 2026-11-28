import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    alter table screening_questions
      add column kind text not null default 'free_text',
      add column options jsonb not null default '[]'::jsonb,
      add column eliminatory boolean not null default false,
      add column passing_option_ids uuid[] not null default '{}'::uuid[]
  `.execute(database);

  await sql`
    alter table screening_questions
      add constraint screening_questions_kind_check
      check (kind in ('free_text', 'single_choice'))
  `.execute(database);

  await sql`
    alter table job_template_screening_questions
      add column kind text not null default 'free_text',
      add column options jsonb not null default '[]'::jsonb,
      add column eliminatory boolean not null default false,
      add column passing_option_ids uuid[] not null default '{}'::uuid[]
  `.execute(database);

  await sql`
    alter table job_template_screening_questions
      add constraint job_template_screening_questions_kind_check
      check (kind in ('free_text', 'single_choice'))
  `.execute(database);

  await sql`
    update ats_runtime
    set schema_version = ${"017_screening_question_enrichment"}
  `.execute(database);
}
