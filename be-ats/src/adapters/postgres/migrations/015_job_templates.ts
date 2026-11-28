import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("job_templates")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("name", "text", (column) => column.notNull())
    .addColumn("version", "integer", (column) => column.notNull())
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .addColumn("updated_at", "timestamptz", (column) => column.notNull())
    .addColumn("title", "text")
    .addColumn("description", "text")
    .addColumn("department", "text")
    .addColumn("employment_type", "text", (column) =>
      column.check(
        sql`employment_type is null or employment_type in ('full_time', 'part_time', 'contract', 'intern')`,
      ),
    )
    .addColumn("seniority", "text", (column) =>
      column.check(
        sql`seniority is null or seniority in ('junior', 'mid', 'senior', 'staff', 'principal')`,
      ),
    )
    .addColumn("headcount", "integer", (column) =>
      column.check(sql`headcount is null or headcount >= 1`),
    )
    .addColumn("responsibilities", "text")
    .addColumn("requirements", "text")
    .addColumn("nice_to_haves", "text")
    .addColumn("work_mode", "text", (column) =>
      column.check(
        sql`work_mode is null or work_mode in ('onsite', 'hybrid', 'remote')`,
      ),
    )
    .addColumn("location", "text")
    .addColumn("timezone", "text")
    .addColumn("currency", "text")
    .addColumn("salary_min", "double precision")
    .addColumn("salary_max", "double precision")
    .addColumn("pay_period", "text", (column) =>
      column.check(
        sql`pay_period is null or pay_period in ('hourly', 'monthly', 'yearly')`,
      ),
    )
    .addColumn("benefits_summary", "text")
    .addColumn("business_justification", "text")
    .addColumn("target_hire_date", "text")
    .addColumn("cost_center", "text")
    .addColumn("hiring_manager_name", "text")
    .addColumn("backup_recruiter_note", "text")
    .execute();

  await database.schema
    .createIndex("job_templates_created_at_id_idx")
    .on("job_templates")
    .columns(["created_at", "id"])
    .execute();

  await database.schema
    .createTable("job_template_stages")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("job_template_id", "uuid", (column) =>
      column.notNull().references("job_templates.id"),
    )
    .addColumn("name", "text", (column) => column.notNull())
    .addColumn("normalized_name", "text", (column) => column.notNull())
    .addColumn("position", "integer", (column) => column.notNull())
    .addUniqueConstraint("job_template_stages_template_id_position_unique", [
      "job_template_id",
      "position",
    ])
    .addUniqueConstraint(
      "job_template_stages_template_id_normalized_name_unique",
      ["job_template_id", "normalized_name"],
    )
    .execute();

  await database.schema
    .createIndex("job_template_stages_template_id_idx")
    .on("job_template_stages")
    .column("job_template_id")
    .execute();

  await database.schema
    .createTable("job_template_criteria")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("job_template_id", "uuid", (column) =>
      column.notNull().references("job_templates.id"),
    )
    .addColumn("stage_id", "uuid", (column) =>
      column.notNull().references("job_template_stages.id"),
    )
    .addColumn("name", "text", (column) => column.notNull())
    .addColumn("normalized_name", "text", (column) => column.notNull())
    .addColumn("description", "text", (column) => column.notNull())
    .addColumn("position", "integer", (column) => column.notNull())
    .addUniqueConstraint("job_template_criteria_stage_id_position_unique", [
      "stage_id",
      "position",
    ])
    .addUniqueConstraint(
      "job_template_criteria_stage_id_normalized_name_unique",
      ["stage_id", "normalized_name"],
    )
    .execute();

  await database.schema
    .createIndex("job_template_criteria_template_id_idx")
    .on("job_template_criteria")
    .column("job_template_id")
    .execute();

  await database.schema
    .createTable("job_template_screening_questions")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("job_template_id", "uuid", (column) =>
      column.notNull().references("job_templates.id"),
    )
    .addColumn("prompt", "text", (column) => column.notNull())
    .addColumn("position", "integer", (column) => column.notNull())
    .addUniqueConstraint(
      "job_template_screening_questions_template_id_position_unique",
      ["job_template_id", "position"],
    )
    .execute();

  await database.schema
    .createIndex("job_template_screening_questions_template_id_idx")
    .on("job_template_screening_questions")
    .column("job_template_id")
    .execute();

  await sql`
    update ats_runtime
    set schema_version = ${"015_job_templates"}
  `.execute(database);
}
