import type {
  Application,
  ApplicationDecision,
  StageTransition,
} from "../../domain/applications/application.js";
import type { ApplicationNote } from "../../domain/application-notes/application-note.js";
import type { Candidate } from "../../domain/candidates/candidate.js";
import type { Evaluation } from "../../domain/evaluations/evaluation.js";
import type { InterviewRecord } from "../../domain/interviews/interview.js";
import type { Job } from "../../domain/jobs/job.js";
import type { ApplicationDetailRepresentation } from "../contracts/commands.js";
import { toApplicationRepresentation } from "./application-representation.js";
import { toCandidateRepresentation } from "../candidates/candidate-representation.js";
import { toJobRepresentation } from "../jobs/job-representation.js";

export interface ApplicationDetail {
  application: Application;
  candidate: Candidate;
  job: Job;
  stageTransitions: readonly StageTransition[];
  decisions: readonly ApplicationDecision[];
  evaluations: readonly Evaluation[];
  interviews: readonly InterviewRecord[];
  notes: readonly ApplicationNote[];
}

function compareByTimeThenId(
  leftTime: Date,
  leftId: string,
  rightTime: Date,
  rightId: string,
): number {
  const byTime = leftTime.getTime() - rightTime.getTime();
  if (byTime !== 0) {
    return byTime;
  }
  return leftId < rightId ? -1 : leftId > rightId ? 1 : 0;
}

export function toApplicationDetailRepresentation(
  detail: ApplicationDetail,
): ApplicationDetailRepresentation {
  const application = toApplicationRepresentation(detail.application);
  const stageTransitions = [...detail.stageTransitions].sort((left, right) =>
    compareByTimeThenId(
      left.occurredAt,
      left.id,
      right.occurredAt,
      right.id,
    ),
  );
  const decisions = [...detail.decisions].sort((left, right) =>
    compareByTimeThenId(
      left.occurredAt,
      left.id,
      right.occurredAt,
      right.id,
    ),
  );
  const evaluations = [...detail.evaluations].sort((left, right) =>
    compareByTimeThenId(
      left.recordedAt,
      left.id,
      right.recordedAt,
      right.id,
    ),
  );
  const interviews = [...detail.interviews].sort((left, right) =>
    compareByTimeThenId(
      left.occurredAt,
      left.id,
      right.occurredAt,
      right.id,
    ),
  );
  const notes = [...detail.notes].sort((left, right) =>
    compareByTimeThenId(
      left.recordedAt,
      left.id,
      right.recordedAt,
      right.id,
    ),
  );

  return {
    ...application,
    candidate: toCandidateRepresentation(detail.candidate),
    job: toJobRepresentation(detail.job),
    stageTransitions: stageTransitions.map((transition) => ({
      id: transition.id,
      applicationId: transition.applicationId,
      fromStageId: transition.fromStageId,
      toStageId: transition.toStageId,
      actorId: transition.actorId,
      occurredAt: transition.occurredAt.toISOString(),
    })),
    decisions: decisions.map((decision) => ({
      id: decision.id,
      applicationId: decision.applicationId,
      kind: decision.kind,
      justification: decision.justification,
      actorId: decision.actorId,
      occurredAt: decision.occurredAt.toISOString(),
      citedEvaluationIds: [...decision.citedEvaluationIds].sort((left, right) =>
        left < right ? -1 : left > right ? 1 : 0,
      ),
      stageTransitionId: decision.stageTransitionId,
    })),
    evaluations: evaluations.map((evaluation) => ({
      id: evaluation.id,
      applicationId: evaluation.applicationId,
      stageId: evaluation.stageId,
      actorId: evaluation.actorId,
      recommendation: evaluation.recommendation,
      responses: [...evaluation.responses]
        .sort((left, right) =>
          left.criterionId < right.criterionId
            ? -1
            : left.criterionId > right.criterionId
              ? 1
              : 0,
        )
        .map((response) => ({
          criterionId: response.criterionId,
          score: response.score,
          evidence: response.evidence,
        })),
      supersedesEvaluationId: evaluation.supersedesEvaluationId,
      recordedAt: evaluation.recordedAt.toISOString(),
    })),
    interviews: interviews.map((interview) => ({
      id: interview.id,
      applicationId: interview.applicationId,
      stageId: interview.stageId,
      actorId: interview.actorId,
      summary: interview.summary,
      occurredAt: interview.occurredAt.toISOString(),
      recordedAt: interview.recordedAt.toISOString(),
      participants: interview.participants.map((participant) => ({
        name: participant.name,
        role: participant.role,
        actorId: participant.actorId,
      })),
    })),
    notes: notes.map((note) => ({
      id: note.id,
      applicationId: note.applicationId,
      stageId: note.stageId,
      actorId: note.actorId,
      text: note.text,
      recordedAt: note.recordedAt.toISOString(),
    })),
  };
}
