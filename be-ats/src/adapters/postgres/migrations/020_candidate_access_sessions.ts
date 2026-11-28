import { type Kysely, sql } from "kysely";

export async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable("candidate_access_challenges")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("email", "text", (column) => column.notNull())
    .addColumn("normalized_email", "text", (column) => column.notNull())
    .addColumn("token_hash", "text", (column) => column.notNull())
    .addColumn("expires_at", "timestamptz", (column) => column.notNull())
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .addUniqueConstraint("candidate_access_challenges_normalized_email_unique", [
      "normalized_email",
    ])
    .execute();

  await database.schema
    .createIndex("candidate_access_challenges_token_hash_idx")
    .on("candidate_access_challenges")
    .column("token_hash")
    .execute();

  await database.schema
    .createTable("candidate_access_sessions")
    .addColumn("id", "uuid", (column) => column.primaryKey())
    .addColumn("candidate_id", "uuid", (column) =>
      column.notNull().references("candidates.id"),
    )
    .addColumn("token_hash", "text", (column) => column.notNull().unique())
    .addColumn("expires_at", "timestamptz", (column) => column.notNull())
    .addColumn("created_at", "timestamptz", (column) => column.notNull())
    .addColumn("revoked_at", "timestamptz")
    .execute();

  await database.schema
    .createIndex("candidate_access_sessions_candidate_id_idx")
    .on("candidate_access_sessions")
    .column("candidate_id")
    .execute();

  await sql`
    update ats_runtime
    set schema_version = ${"020_candidate_access_sessions"}
  `.execute(database);
}
