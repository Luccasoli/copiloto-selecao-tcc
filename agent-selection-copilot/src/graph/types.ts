import type {
  InsightAlert,
  InsightCost,
  InsightCriterionScore,
  InsightRecommendation,
} from "../insights/types.js";

export type StageCriterion = {
  id: string;
  name: string;
  description: string;
};

/** What the LLM roles receive: no candidate identity field, by construction. */
export type EvaluationGraphInput = {
  criteria: StageCriterion[];
  resumeSnapshot: string;
  screeningAnswers: Array<{ prompt: string; answer: string }>;
  jobTitle: string;
};

/**
 * Graph entry point. `candidate` is read only by the `redact` node (ticket 29)
 * and never reaches `EvaluationGraphLlm`.
 */
export type EvaluationGraphRunInput = EvaluationGraphInput & {
  candidate: { name: string; email: string };
};

export type EvaluationGraphResult = {
  suggestedEvaluation: {
    recommendation: InsightRecommendation;
    recommendationRationale: string;
    responses: InsightCriterionScore[];
    alerts: InsightAlert[];
  };
  cost: InsightCost;
};

export type CriterionNodeResult = {
  responses: InsightCriterionScore[];
  cost: InsightCost;
};

export type ConsistencyNodeResult = {
  alerts: InsightAlert[];
  cost: InsightCost;
};

export type ConsolidatorNodeResult = {
  recommendation: InsightRecommendation;
  recommendationRationale: string;
  cost: InsightCost;
};
