import type { Application } from "../applications/application.js";
import type { Stage } from "../jobs/job.js";

export type InterviewParticipantRole = "candidate" | "interviewer" | "other";

export interface InterviewParticipantSnapshot {
  name: string;
  role: InterviewParticipantRole;
  actorId: string | null;
}

export interface InterviewRecord {
  id: string;
  applicationId: string;
  stageId: string;
  actorId: string;
  summary: string;
  occurredAt: Date;
  recordedAt: Date;
  participants: readonly InterviewParticipantSnapshot[];
}

export type RecordInterviewResult =
  | { ok: true; application: Application; interview: InterviewRecord }
  | {
      ok: false;
      code:
        | "invalid_input"
        | "version_conflict"
        | "stage_not_in_process"
        | "future_occurred_at"
        | "unknown_participant_actor";
    };

const PARTICIPANT_ROLES: ReadonlySet<InterviewParticipantRole> = new Set([
  "candidate",
  "interviewer",
  "other",
]);

export function recordInterview(input: {
  application: Application;
  expectedVersion: number;
  stages: readonly Stage[];
  stageId: string;
  summary: string;
  occurredAt: Date;
  participants: readonly {
    name: string;
    role: InterviewParticipantRole;
    actorId: string | null;
  }[];
  knownRecruiterIds: ReadonlySet<string>;
  actorId: string;
  createId: () => string;
  now: () => Date;
}): RecordInterviewResult {
  if (input.expectedVersion !== input.application.version) {
    return { ok: false, code: "version_conflict" };
  }

  if (input.summary.trim().length === 0) {
    return { ok: false, code: "invalid_input" };
  }

  if (input.participants.length === 0) {
    return { ok: false, code: "invalid_input" };
  }

  const stage = input.stages.find((item) => item.id === input.stageId);
  if (stage === undefined) {
    return { ok: false, code: "stage_not_in_process" };
  }

  const recordedAt = input.now();
  if (input.occurredAt.getTime() > recordedAt.getTime()) {
    return { ok: false, code: "future_occurred_at" };
  }

  const participants: InterviewParticipantSnapshot[] = [];
  for (const participant of input.participants) {
    if (participant.name.trim().length === 0) {
      return { ok: false, code: "invalid_input" };
    }
    if (!PARTICIPANT_ROLES.has(participant.role)) {
      return { ok: false, code: "invalid_input" };
    }
    if (
      participant.actorId !== null &&
      !input.knownRecruiterIds.has(participant.actorId)
    ) {
      return { ok: false, code: "unknown_participant_actor" };
    }
    participants.push({
      name: participant.name,
      role: participant.role,
      actorId: participant.actorId,
    });
  }

  return {
    ok: true,
    application: input.application,
    interview: {
      id: input.createId(),
      applicationId: input.application.id,
      stageId: stage.id,
      actorId: input.actorId,
      summary: input.summary,
      occurredAt: input.occurredAt,
      recordedAt,
      participants,
    },
  };
}
