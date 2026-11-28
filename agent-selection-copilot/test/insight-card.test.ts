import { describe, expect, it } from "vitest";

import { buildEvaluationInsightCard } from "../src/insight-card.js";
import type { InsightRecord } from "../src/insights/types.js";

const insight: InsightRecord = {
  id: "insight-1",
  jobId: "10000000-0000-4000-8000-000000000006",
  applicationId: "20000000-0000-4000-8000-000000000001",
  stageId: "30000000-0000-4000-8000-000000000001",
  criteriaVersion: 2,
  status: "pronto",
  suggestedEvaluation: {
    recommendation: "yes",
    recommendationRationale: "Notas altas e sem alertas relevantes.",
    responses: [
      {
        criterionId: "70000000-0000-4000-8000-000000000001",
        criterionName: "TypeScript",
        score: 4,
        evidence: "5 years",
        supportedByText: true,
      },
    ],
    alerts: [],
  },
  cost: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
  errorDetail: null,
  confirmedEvaluationId: null,
  redactionVersion: null,
  configKey: null,
  inputsHash: null,
  createdAt: "2026-09-06T12:00:00.000Z",
  updatedAt: "2026-09-06T12:00:01.000Z",
};

describe("buildEvaluationInsightCard", () => {
  it("exposes pronto status, scores, and cost on the card", () => {
    const card = buildEvaluationInsightCard({
      insight,
      jobId: insight.jobId,
      applicationId: insight.applicationId,
      delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      candidate: { id: "c1", name: "Jane Doe" },
      stage: { id: insight.stageId, name: "Screening" },
    });

    expect(card.kind).toBe("evaluation_insight");
    expect(card.insight.status).toBe("pronto");
    expect(card.insight.suggestedEvaluation?.responses[0]?.score).toBe(4);
    expect(card.insight.cost?.totalTokens).toBe(15);
  });
});
