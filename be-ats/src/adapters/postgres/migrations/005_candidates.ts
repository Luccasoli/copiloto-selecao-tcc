import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`create extension if not exists pg_trgm with schema public`.execute(
    database,
  );

  await database.schema
    .createTable("candidates")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("name", "text", (column) => column.notNull())
    .addColumn("normalized_name", "text", (column) => column.notNull())
    .addColumn("email", "text", (column) => column.notNull())
    .addColumn("normalized_email", "text", (column) => column.notNull())
    .addColumn("version", "integer", (column) => column.notNull())
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .addColumn("updated_at", "timestamptz", (column) => column.notNull())
    .addUniqueConstraint("candidates_normalized_email_unique", [
      "normalized_email",
    ])
    .execute();

  await database.schema
    .createIndex("candidates_created_at_id_idx")
    .on("candidates")
    .columns(["created_at", "id"])
    .execute();

  await sql`
    create index candidates_normalized_name_trgm_idx
      on candidates using gin (normalized_name public.gin_trgm_ops)
  `.execute(database);

  await sql`
    create index candidates_normalized_email_trgm_idx
      on candidates using gin (normalized_email public.gin_trgm_ops)
  `.execute(database);
}
