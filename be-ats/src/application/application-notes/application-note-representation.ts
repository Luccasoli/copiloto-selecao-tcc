import type { Application } from "../../domain/applications/application.js";
import type { ApplicationNote } from "../../domain/application-notes/application-note.js";
import type { ApplicationNoteRepresentation } from "../contracts/commands.js";
import { toApplicationRepresentation } from "../applications/application-representation.js";

export function toApplicationNoteRepresentation(input: {
  note: ApplicationNote;
  application: Application;
}): ApplicationNoteRepresentation {
  const application = toApplicationRepresentation(input.application);
  return {
    id: input.note.id,
    version: application.version,
    createdAt: application.createdAt,
    updatedAt: application.updatedAt,
    applicationId: input.note.applicationId,
    stageId: input.note.stageId,
    actorId: input.note.actorId,
    text: input.note.text,
    recordedAt: input.note.recordedAt.toISOString(),
    application,
  };
}
