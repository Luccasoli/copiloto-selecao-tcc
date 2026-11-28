import { createHash } from "node:crypto";

import type { ActorType } from "../domain/actors/actor.js";

export interface ProvisionActorInput {
  type: ActorType;
  displayName: string;
  active: boolean;
  token: string;
  allowedOperations?: readonly string[];
  id?: string;
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
