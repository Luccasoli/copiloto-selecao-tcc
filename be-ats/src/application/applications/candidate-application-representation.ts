import type { Application } from "../../domain/applications/application.js";
import { cloneScreeningAnswer } from "../../domain/applications/application.js";
import type { CandidateApplicationRepresentation } from "../contracts/commands.js";
import { toCandidateApplicationStatusLabel } from "./candidate-application-status-label.js";

export function toCandidateApplicationRepresentation(input: {
  application: Application;
  jobTitle: string;
  screeningKnockout: boolean;
}): CandidateApplicationRepresentation {
  return {
    id: input.application.id,
    candidateId: input.application.candidateId,
    jobId: input.application.jobId,
    jobTitle: input.jobTitle,
    resumeSnapshot: input.application.resumeSnapshot,
    status: input.application.status,
    statusLabel: toCandidateApplicationStatusLabel({
      status: input.application.status,
      screeningKnockout: input.screeningKnockout,
    }),
    screeningAnswers: input.application.screeningAnswers.map(
      cloneScreeningAnswer,
    ),
    screeningKnockout: input.screeningKnockout,
    version: input.application.version,
    createdAt: input.application.createdAt.toISOString(),
    updatedAt: input.application.updatedAt.toISOString(),
  };
}
