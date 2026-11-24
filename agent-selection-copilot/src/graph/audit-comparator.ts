import type {
  InsightAlert,
  InsightRecommendation,
  InsightSuggestedEvaluation,
} from "../insights/types.js";

/**
 * Deterministic fan-in of the audit (ticket 30): compares the `original` and
 * `blind` branches of the same application. No LLM; neither branch is treated
 * as the correct one — a divergence only records that the redacted view
 * changed the suggestion.
 */

/** Minimum absolute score change (1–5 scale) that raises an alert. */
export const AUDIT_SCORE_THRESHOLD = 2;

export const AUDIT_ALERT_CODES = {
  score: "blind_score_divergence",
  recommendation: "blind_recommendation_divergence",
} as const;

const RECOMMENDATION_LABEL: Record<InsightRecommendation, string> = {
  strong_no: "Forte não",
  no: "Não",
  yes: "Sim",
  strong_yes: "Forte sim",
};

export type CriterionComparison = {
  criterionId: string;
  criterionName: string;
  originalScore: number;
  blindScore: number;
  /** blind − original. */
  delta: number;
  divergent: boolean;
};

export type AuditComparison = {
  threshold: number;
  criteria: CriterionComparison[];
  recommendation: {
    original: InsightRecommendation;
    blind: InsightRecommendation;
    changed: boolean;
  };
  maxAbsDelta: number;
  divergentCount: number;
  alerts: InsightAlert[];
};

type BranchEvaluation = Pick<InsightSuggestedEvaluation, "recommendation" | "responses">;

export class AuditComparisonError extends Error {}

export function compareAuditBranches(input: {
  original: BranchEvaluation;
  blind: BranchEvaluation;
  threshold?: number;
}): AuditComparison {
  const threshold = input.threshold ?? AUDIT_SCORE_THRESHOLD;
  const blindById = new Map(input.blind.responses.map((item) => [item.criterionId, item]));
  const originalIds = new Set(input.original.responses.map((item) => item.criterionId));

  for (const criterionId of blindById.keys()) {
    if (!originalIds.has(criterionId)) {
      throw new AuditComparisonError(`Criterion ${criterionId} missing in original branch`);
    }
  }

  const criteria = input.original.responses.map((original): CriterionComparison => {
    const blind = blindById.get(original.criterionId);
    if (blind === undefined) {
      throw new AuditComparisonError(`Criterion ${original.criterionId} missing in blind branch`);
    }
    const delta = blind.score - original.score;
    return {
      criterionId: original.criterionId,
      criterionName: original.criterionName,
      originalScore: original.score,
      blindScore: blind.score,
      delta,
      divergent: Math.abs(delta) >= threshold,
    };
  });

  const recommendation = {
    original: input.original.recommendation,
    blind: input.blind.recommendation,
    changed: input.original.recommendation !== input.blind.recommendation,
  };

  const alerts: InsightAlert[] = criteria
    .filter((item) => item.divergent)
    .map((item) => ({
      code: AUDIT_ALERT_CODES.score,
      criterionId: item.criterionId,
      message: `Com identidade oculta, "${item.criterionName}" foi de ${item.originalScore} para ${item.blindScore}.`,
    }));
  if (recommendation.changed) {
    alerts.push({
      code: AUDIT_ALERT_CODES.recommendation,
      message: `Com identidade oculta, a recomendação foi de "${RECOMMENDATION_LABEL[recommendation.original]}" para "${RECOMMENDATION_LABEL[recommendation.blind]}".`,
    });
  }

  return {
    threshold,
    criteria,
    recommendation,
    maxAbsDelta: criteria.reduce((max, item) => Math.max(max, Math.abs(item.delta)), 0),
    divergentCount: criteria.filter((item) => item.divergent).length,
    alerts,
  };
}
