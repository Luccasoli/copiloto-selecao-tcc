export type ActorType = "recruiter" | "automation";

export interface Actor {
  id: string;
  type: ActorType;
  displayName: string;
  active: boolean;
  allowedOperations: readonly string[];
}
