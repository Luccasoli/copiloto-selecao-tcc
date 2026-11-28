import type { Actor } from "../domain/actors/actor.js";
import type { Command } from "./contracts/commands.js";
import type { ApplicationContext } from "./contracts/context.js";
import type { QueryRequest } from "./contracts/queries.js";

export type StableOperationName = Command["type"] | QueryRequest["type"];

export function resolveOperationName(
  request: Command | QueryRequest,
): StableOperationName {
  return request.type;
}

export function isOperationAllowed(
  actor: Actor,
  operation: StableOperationName,
): boolean {
  if (!actor.active) {
    return false;
  }

  if (actor.type === "recruiter") {
    return true;
  }

  return actor.allowedOperations.includes(operation);
}

export function assertAuthorized(
  context: ApplicationContext,
  operation: StableOperationName,
): { ok: true } | { ok: false; code: "operation_not_allowed" } {
  if (!isOperationAllowed(context.actor, operation)) {
    return { ok: false, code: "operation_not_allowed" };
  }

  return { ok: true };
}
