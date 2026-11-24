import type { Application } from "../../domain/applications/application.js";
import { cloneScreeningAnswer } from "../../domain/applications/application.js";
import type { ApplicationRepresentation } from "../contracts/commands.js";

export function toApplicationRepresentation(
  application: Application,
): ApplicationRepresentation {
  return {
    id: application.id,
    candidateId: application.candidateId,
    jobId: application.jobId,
    resumeSnapshot: application.resumeSnapshot,
    status: application.status,
    currentStageId: application.currentStageId,
    screeningAnswers: application.screeningAnswers.map(cloneScreeningAnswer),
    version: application.version,
    createdAt: application.createdAt.toISOString(),
    updatedAt: application.updatedAt.toISOString(),
  };
}
