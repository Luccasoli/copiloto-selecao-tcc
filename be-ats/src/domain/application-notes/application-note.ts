import type { Application } from "../applications/application.js";
import type { Stage } from "../jobs/job.js";

export interface ApplicationNote {
  id: string;
  applicationId: string;
  stageId: string | null;
  actorId: string;
  text: string;
  recordedAt: Date;
}

export type AddApplicationNoteResult =
  | { ok: true; application: Application; note: ApplicationNote }
  | {
      ok: false;
      code: "invalid_input" | "version_conflict" | "stage_not_in_process";
    };

export function addApplicationNote(input: {
  application: Application;
  expectedVersion: number;
  stages: readonly Stage[];
  stageId: string | null;
  text: string;
  actorId: string;
  createId: () => string;
  now: () => Date;
}): AddApplicationNoteResult {
  if (input.expectedVersion !== input.application.version) {
    return { ok: false, code: "version_conflict" };
  }

  if (input.text.trim().length === 0) {
    return { ok: false, code: "invalid_input" };
  }

  let stageId: string | null = null;
  if (input.stageId !== null) {
    const stage = input.stages.find((item) => item.id === input.stageId);
    if (stage === undefined) {
      return { ok: false, code: "stage_not_in_process" };
    }
    stageId = stage.id;
  }

  return {
    ok: true,
    application: input.application,
    note: {
      id: input.createId(),
      applicationId: input.application.id,
      stageId,
      actorId: input.actorId,
      text: input.text,
      recordedAt: input.now(),
    },
  };
}
