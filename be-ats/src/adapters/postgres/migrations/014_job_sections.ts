import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`
    alter table jobs
      alter column description drop not null,
      add column department text,
      add column employment_type text
        check (
          employment_type is null
          or employment_type in ('full_time', 'part_time', 'contract', 'intern')
        ),
      add column seniority text
        check (
          seniority is null
          or seniority in ('junior', 'mid', 'senior', 'staff', 'principal')
        ),
      add column headcount integer check (headcount is null or headcount >= 1),
      add column responsibilities text,
      add column requirements text,
      add column nice_to_haves text,
      add column work_mode text
        check (
          work_mode is null or work_mode in ('onsite', 'hybrid', 'remote')
        ),
      add column location text,
      add column timezone text,
      add column currency text,
      add column salary_min double precision,
      add column salary_max double precision,
      add column pay_period text
        check (
          pay_period is null or pay_period in ('hourly', 'monthly', 'yearly')
        ),
      add column benefits_summary text,
      add column business_justification text,
      add column target_hire_date text,
      add column cost_center text,
      add column hiring_manager_name text,
      add column backup_recruiter_note text
  `.execute(database);

  await database.schema
    .createTable("screening_questions")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("job_id", "uuid", (column) =>
      column.notNull().references("jobs.id"),
    )
    .addColumn("prompt", "text", (column) => column.notNull())
    .addColumn("position", "integer", (column) => column.notNull())
    .addUniqueConstraint("screening_questions_job_id_position_unique", [
      "job_id",
      "position",
    ])
    .execute();

  await database.schema
    .createIndex("screening_questions_job_id_idx")
    .on("screening_questions")
    .column("job_id")
    .execute();

  await sql`
    update ats_runtime
    set schema_version = ${"014_job_sections"}
  `.execute(database);
}
