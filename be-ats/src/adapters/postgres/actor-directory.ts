import type { Actor } from "../../domain/actors/actor.js";
import { hashToken } from "../../application/actor-credentials.js";
import type { AtsDatabase } from "./database.js";

export async function authenticateActorByToken(
  database: AtsDatabase,
  token: string,
): Promise<Actor | null> {
  const row = await database
    .selectFrom("actor_token_hashes")
    .innerJoin("actors", "actors.id", "actor_token_hashes.actor_id")
    .select([
      "actors.id",
      "actors.type",
      "actors.display_name",
      "actors.active",
    ])
    .where("actor_token_hashes.token_hash", "=", hashToken(token))
    .executeTakeFirst();

  if (row === undefined || !row.active) {
    return null;
  }

  return loadActor(database, row);
}

export async function findActorById(
  database: AtsDatabase,
  id: string,
): Promise<Actor | null> {
  const row = await database
    .selectFrom("actors")
    .select(["id", "type", "display_name", "active"])
    .where("id", "=", id)
    .executeTakeFirst();

  if (row === undefined) {
    return null;
  }

  return loadActor(database, row);
}

export async function auditOperationExists(
  database: AtsDatabase,
  operationId: string,
): Promise<boolean> {
  const row = await database
    .selectFrom("audit_entries")
    .select("operation_id")
    .where("operation_id", "=", operationId)
    .executeTakeFirst();

  return row !== undefined;
}

async function loadActor(
  database: AtsDatabase,
  row: {
    id: string;
    type: Actor["type"];
    display_name: string;
    active: boolean;
  },
): Promise<Actor> {
  const allowedOperations =
    row.type === "automation"
      ? (
          await database
            .selectFrom("automation_allowed_operations")
            .select("operation_name")
            .where("actor_id", "=", row.id)
            .execute()
        ).map((entry) => entry.operation_name)
      : [];

  return {
    id: row.id,
    type: row.type,
    displayName: row.display_name,
    active: row.active,
    allowedOperations,
  };
}
