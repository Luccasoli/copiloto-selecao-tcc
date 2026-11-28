import { describe, expect, it } from "vitest";

import {
  insightListLabel,
  pickInsightForApplication,
} from "../src/insight-list-label.js";
import type { InsightRecord } from "../src/insights/types.js";

const STAGE_A = "30000000-0000-4000-8000-000000000001";
const STAGE_B = "30000000-0000-4000-8000-000000000002";

function baseInsight(
  overrides: Partial<InsightRecord> & Pick<InsightRecord, "applicationId" | "status">,
): InsightRecord {
  return {
    id: "insight-1",
    jobId: "10000000-0000-4000-8000-000000000006",
    stageId: STAGE_A,
    criteriaVersion: 2,
    suggestedEvaluation: null,
    cost: null,
    errorDetail: null,
    confirmedEvaluationId: null,
    redactionVersion: null,
    configKey: null,
    inputsHash: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("insightListLabel", () => {
  it("labels pronto insights by recommendation", () => {
    expect(
      insightListLabel(
        baseInsight({
          applicationId: "a",
          status: "pronto",
          suggestedEvaluation: {
            recommendation: "yes",
            recommendationRationale: "Bom alinhamento.",
            responses: [],
            alerts: [],
          },
        }),
      ),
    ).toBe("Sim");
  });

  it("labels non-pronto statuses", () => {
    expect(
      insightListLabel(baseInsight({ applicationId: "a", status: "analisando" })),
    ).toBe("Analisando");
    expect(
      insightListLabel(baseInsight({ applicationId: "a", status: "falha" })),
    ).toBe("Falha");
  });
});

describe("pickInsightForApplication", () => {
  it("prefers pronto over other statuses for the same stage+version", () => {
    const picked = pickInsightForApplication(
      [
        baseInsight({
          id: "1",
          applicationId: "app-a",
          status: "analisando",
          updatedAt: "2026-01-02T00:00:00.000Z",
        }),
        baseInsight({
          id: "2",
          applicationId: "app-a",
          status: "pronto",
          updatedAt: "2026-01-01T00:00:00.000Z",
        }),
        baseInsight({
          id: "3",
          applicationId: "app-b",
          status: "pronto",
        }),
      ],
      "app-a",
      { stageId: STAGE_A, criteriaVersion: 2 },
    );
    expect(picked?.id).toBe("2");
  });

  it("ignores pronto insights from another stage or criteriaVersion", () => {
    const picked = pickInsightForApplication(
      [
        baseInsight({
          id: "old-stage",
          applicationId: "app-a",
          stageId: STAGE_A,
          status: "pronto",
        }),
        baseInsight({
          id: "old-version",
          applicationId: "app-a",
          stageId: STAGE_B,
          criteriaVersion: 1,
          status: "pronto",
        }),
      ],
      "app-a",
      { stageId: STAGE_B, criteriaVersion: 2 },
    );
    expect(picked).toBeNull();
  });
});
