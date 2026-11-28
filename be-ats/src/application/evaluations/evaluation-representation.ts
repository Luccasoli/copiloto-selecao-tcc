import type { Application } from "../../domain/applications/application.js";
import type { Evaluation } from "../../domain/evaluations/evaluation.js";
import type { EvaluationRepresentation } from "../contracts/commands.js";
import { toApplicationRepresentation } from "../applications/application-representation.js";

export function toEvaluationRepresentation(input: {
  evaluation: Evaluation;
  application: Application;
}): EvaluationRepresentation {
  const application = toApplicationRepresentation(input.application);
  return {
    id: input.evaluation.id,
    version: application.version,
    createdAt: application.createdAt,
    updatedAt: application.updatedAt,
    applicationId: input.evaluation.applicationId,
    stageId: input.evaluation.stageId,
    actorId: input.evaluation.actorId,
    recommendation: input.evaluation.recommendation,
    responses: input.evaluation.responses.map((response) => ({
      criterionId: response.criterionId,
      score: response.score,
      evidence: response.evidence,
    })),
    supersedesEvaluationId: input.evaluation.supersedesEvaluationId,
    recordedAt: input.evaluation.recordedAt.toISOString(),
    application,
  };
}
