import type { Application } from "../../domain/applications/application.js";
import type { InterviewRecord } from "../../domain/interviews/interview.js";
import type { InterviewRepresentation } from "../contracts/commands.js";
import { toApplicationRepresentation } from "../applications/application-representation.js";

export function toInterviewRepresentation(input: {
  interview: InterviewRecord;
  application: Application;
}): InterviewRepresentation {
  const application = toApplicationRepresentation(input.application);
  return {
    id: input.interview.id,
    version: application.version,
    createdAt: application.createdAt,
    updatedAt: application.updatedAt,
    applicationId: input.interview.applicationId,
    stageId: input.interview.stageId,
    actorId: input.interview.actorId,
    summary: input.interview.summary,
    occurredAt: input.interview.occurredAt.toISOString(),
    recordedAt: input.interview.recordedAt.toISOString(),
    participants: input.interview.participants.map((participant) => ({
      name: participant.name,
      role: participant.role,
      actorId: participant.actorId,
    })),
    application,
  };
}
