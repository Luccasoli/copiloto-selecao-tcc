import type {
  InsightCost,
  InsightRecord,
  InsightSuggestedEvaluation,
} from "./insights/types.js";

export type EvaluationInsightCard = {
  kind: "evaluation_insight";
  scope: {
    jobId: string;
    applicationId: string;
    delegatedRecruiterId: string;
  };
  candidate: {
    id: string;
    name: string;
  };
  stage: {
    id: string;
    name: string;
  };
  insight: {
    id: string;
    status: InsightRecord["status"];
    criteriaVersion: number;
    /** Non-null = the LLM read only redacted text (ticket 29). */
    redactionVersion: string | null;
    suggestedEvaluation: InsightSuggestedEvaluation | null;
    cost: InsightCost | null;
    errorDetail: string | null;
  };
  assistantMessage: string | null;
};

export type BuildEvaluationInsightCardInput = {
  insight: InsightRecord;
  jobId: string;
  applicationId: string;
  delegatedRecruiterId: string;
  candidate: { id: string; name: string };
  stage: { id: string; name: string };
  assistantMessage?: string | null;
};

export function buildEvaluationInsightCard(
  input: BuildEvaluationInsightCardInput,
): EvaluationInsightCard {
  return {
    kind: "evaluation_insight",
    scope: {
      jobId: input.jobId,
      applicationId: input.applicationId,
      delegatedRecruiterId: input.delegatedRecruiterId,
    },
    candidate: input.candidate,
    stage: input.stage,
    insight: {
      id: input.insight.id,
      status: input.insight.status,
      criteriaVersion: input.insight.criteriaVersion,
      redactionVersion: input.insight.redactionVersion,
      suggestedEvaluation: input.insight.suggestedEvaluation,
      cost: input.insight.cost,
      errorDetail: input.insight.errorDetail,
    },
    assistantMessage: input.assistantMessage ?? null,
  };
}
