import { describe, expect, it } from "vitest";
import type { EvaluationInsightCard } from "@/lib/api/selection-copilot";
import { openSuggestionDraft, type InsightConfirmDraft } from "./insight-draft";

const APP = "20000000-0000-4000-8000-000000000001";

function insightCard(
  id: string,
  status: EvaluationInsightCard["insight"]["status"],
  applicationId = APP,
) {
  return {
    role: "card",
    card: {
      kind: "evaluation_insight",
      scope: { jobId: "j", applicationId, delegatedRecruiterId: "r" },
      candidate: { id: "c", name: "Ana" },
      stage: { id: "s", name: "Triagem" },
      insight: {
        id,
        status,
        criteriaVersion: 1,
        suggestedEvaluation: {
          recommendation: "yes",
          recommendationRationale: "ok",
          responses: [
            {
              criterionId: "c1",
              criterionName: "React",
              score: 4,
              evidence: "[NOME] usa React",
              originalEvidence: "Ana usa React",
              supportedByText: true,
            },
          ],
          alerts: [],
        },
        cost: null,
        errorDetail: null,
      },
      assistantMessage: null,
    } as unknown as EvaluationInsightCard,
  };
}

describe("openSuggestionDraft", () => {
  it("uses the latest ready suggestion of the application, with the original evidence", () => {
    const draft = openSuggestionDraft(
      [insightCard("old", "pronto"), { role: "user" }, insightCard("new", "pronto")],
      APP,
      new Map(),
    );
    expect(draft).toEqual({
      insightId: "new",
      recommendation: "yes",
      responses: [{ criterionId: "c1", score: 4, evidence: "Ana usa React" }],
    });
  });

  it("prefers what the recruiter edited", () => {
    const edited: InsightConfirmDraft = {
      recommendation: "no",
      responses: [{ criterionId: "c1", score: 2, evidence: "editado" }],
    };
    expect(
      openSuggestionDraft([insightCard("a", "pronto")], APP, new Map([["a", edited]])),
    ).toEqual({
      insightId: "a",
      ...edited,
    });
  });

  it("returns null when the latest suggestion is no longer ready, or belongs to another application", () => {
    expect(
      openSuggestionDraft(
        [insightCard("a", "pronto"), insightCard("b", "confirmado")],
        APP,
        new Map(),
      ),
    ).toBeNull();
    expect(openSuggestionDraft([insightCard("a", "pronto", "outra")], APP, new Map())).toBeNull();
    expect(openSuggestionDraft([{ role: "user" }], APP, new Map())).toBeNull();
  });
});
