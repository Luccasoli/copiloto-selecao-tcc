import type { AtsDatabase } from "./database.js";
import { EXPECTED_SCHEMA_VERSION } from "./schema-version.js";

export class PostgresReadinessProbe {
  public constructor(private readonly database: AtsDatabase) {}

  public async isReady(): Promise<boolean> {
    try {
      const runtime = await this.database
        .selectFrom("ats_runtime")
        .select("schema_version")
        .where("id", "=", 1)
        .executeTakeFirst();

      return runtime?.schema_version === EXPECTED_SCHEMA_VERSION;
    } catch {
      return false;
    }
  }
}
