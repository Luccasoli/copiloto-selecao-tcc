import type {
  ApplicationDecision,
  Application,
  StageTransition,
} from "../../domain/applications/application.js";
import type {
  ApplicationDecisionRepresentation,
  ApplicationRepresentation,
  MoveApplicationRepresentation,
  StageTransitionRepresentation,
} from "../contracts/commands.js";
import { toApplicationRepresentation } from "./application-representation.js";

export function toStageTransitionRepresentation(
  transition: StageTransition,
): StageTransitionRepresentation {
  return {
    id: transition.id,
    applicationId: transition.applicationId,
    fromStageId: transition.fromStageId,
    toStageId: transition.toStageId,
    actorId: transition.actorId,
    occurredAt: transition.occurredAt.toISOString(),
  };
}

export function toApplicationDecisionRepresentation(
  decision: ApplicationDecision,
): ApplicationDecisionRepresentation {
  return {
    id: decision.id,
    applicationId: decision.applicationId,
    kind: decision.kind,
    justification: decision.justification,
    actorId: decision.actorId,
    occurredAt: decision.occurredAt.toISOString(),
    citedEvaluationIds: [...decision.citedEvaluationIds],
    stageTransitionId: decision.stageTransitionId,
  };
}

export function toMoveApplicationRepresentation(input: {
  application: Application;
  stageTransition: StageTransition;
  decision: ApplicationDecision;
}): MoveApplicationRepresentation {
  const application = toApplicationRepresentation(input.application);
  return {
    id: application.id,
    version: application.version,
    createdAt: application.createdAt,
    updatedAt: application.updatedAt,
    application,
    stageTransition: toStageTransitionRepresentation(input.stageTransition),
    decision: toApplicationDecisionRepresentation(input.decision),
  };
}

export type { ApplicationRepresentation };
