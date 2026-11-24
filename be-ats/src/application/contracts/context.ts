import type { Actor } from "../../domain/actors/actor.js";

export interface ApplicationContext {
  actor: Actor;
  correlationId: string;
  delegatedRecruiterId?: string;
  causationId?: string;
}
