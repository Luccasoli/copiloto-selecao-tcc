import type { Application } from "../applications/application.js";
import type { Criterion } from "../jobs/job.js";

export type Recommendation = "strong_no" | "no" | "yes" | "strong_yes";

export interface EvaluationResponse {
  criterionId: string;
  score: number;
  evidence: string;
}

export interface Evaluation {
  id: string;
  applicationId: string;
  stageId: string;
  actorId: string;
  recommendation: Recommendation;
  responses: readonly EvaluationResponse[];
  supersedesEvaluationId: string | null;
  recordedAt: Date;
}

export type SubmitEvaluationResult =
  | { ok: true; application: Application; evaluation: Evaluation }
  | {
      ok: false;
      code:
        | "invalid_input"
        | "version_conflict"
        | "incomplete_responses"
        | "supersede_forbidden"
        | "supersede_conflict";
    };

const RECOMMENDATIONS: ReadonlySet<Recommendation> = new Set([
  "strong_no",
  "no",
  "yes",
  "strong_yes",
]);

export function submitEvaluation(input: {
  application: Application;
  expectedVersion: number;
  stageCriteria: readonly Criterion[];
  recommendation: Recommendation;
  responses: readonly EvaluationResponse[];
  actorId: string;
  supersedes?: Evaluation;
  predecessorAlreadySuperseded?: boolean;
  createId: () => string;
  now: () => Date;
}): SubmitEvaluationResult {
  if (input.expectedVersion !== input.application.version) {
    return { ok: false, code: "version_conflict" };
  }

  if (!RECOMMENDATIONS.has(input.recommendation)) {
    return { ok: false, code: "invalid_input" };
  }

  const applicableIds = new Set(
    input.stageCriteria.map((criterion) => criterion.id),
  );
  if (applicableIds.size === 0) {
    return { ok: false, code: "incomplete_responses" };
  }

  const seen = new Set<string>();
  const normalizedResponses: EvaluationResponse[] = [];

  for (const response of input.responses) {
    if (seen.has(response.criterionId)) {
      return { ok: false, code: "incomplete_responses" };
    }
    if (!applicableIds.has(response.criterionId)) {
      return { ok: false, code: "incomplete_responses" };
    }
    if (
      !Number.isInteger(response.score) ||
      response.score < 1 ||
      response.score > 5
    ) {
      return { ok: false, code: "invalid_input" };
    }
    if (response.evidence.trim().length === 0) {
      return { ok: false, code: "invalid_input" };
    }
    seen.add(response.criterionId);
    normalizedResponses.push({
      criterionId: response.criterionId,
      score: response.score,
      evidence: response.evidence,
    });
  }

  if (seen.size !== applicableIds.size) {
    return { ok: false, code: "incomplete_responses" };
  }

  let supersedesEvaluationId: string | null = null;
  if (input.supersedes !== undefined) {
    const predecessor = input.supersedes;
    if (predecessor.applicationId !== input.application.id) {
      return { ok: false, code: "supersede_forbidden" };
    }
    if (predecessor.stageId !== input.application.currentStageId) {
      return { ok: false, code: "supersede_forbidden" };
    }
    if (predecessor.actorId !== input.actorId) {
      return { ok: false, code: "supersede_forbidden" };
    }
    if (input.predecessorAlreadySuperseded === true) {
      return { ok: false, code: "supersede_conflict" };
    }
    supersedesEvaluationId = predecessor.id;
  }

  const recordedAt = input.now();
  return {
    ok: true,
    application: input.application,
    evaluation: {
      id: input.createId(),
      applicationId: input.application.id,
      stageId: input.application.currentStageId,
      actorId: input.actorId,
      recommendation: input.recommendation,
      responses: normalizedResponses,
      supersedesEvaluationId,
      recordedAt,
    },
  };
}
