import type {
  Application,
  ApplicationDecision,
} from "../../domain/applications/application.js";
import type { ApplicationStatusChangeRepresentation } from "../contracts/commands.js";
import { toApplicationRepresentation } from "./application-representation.js";
import { toApplicationDecisionRepresentation } from "./move-application-representation.js";

export function toApplicationStatusChangeRepresentation(input: {
  application: Application;
  decision: ApplicationDecision;
}): ApplicationStatusChangeRepresentation {
  const application = toApplicationRepresentation(input.application);
  return {
    id: application.id,
    version: application.version,
    createdAt: application.createdAt,
    updatedAt: application.updatedAt,
    application,
    decision: toApplicationDecisionRepresentation(input.decision),
  };
}
