import { describe, expect, it } from "vitest";
import { normalizeEvaluationSubmit } from "./evaluation-submit";

describe("normalizeEvaluationSubmit", () => {
  it("trims evidence and accepts a complete payload", () => {
    expect(
      normalizeEvaluationSubmit({
        recommendation: "yes",
        responses: [{ criterionId: "crit-1", score: 4, evidence: "  Solid  " }],
      }),
    ).toEqual({
      ok: true,
      body: {
        recommendation: "yes",
        responses: [{ criterionId: "crit-1", score: 4, evidence: "Solid" }],
      },
    });
  });

  it("rejects blank evidence with criterionId", () => {
    expect(
      normalizeEvaluationSubmit({
        recommendation: "yes",
        responses: [{ criterionId: "crit-1", score: 4, evidence: "   " }],
      }),
    ).toEqual({
      ok: false,
      error: "Evidência é obrigatória em cada critério.",
      criterionId: "crit-1",
    });
  });

  it("rejects out-of-range score", () => {
    expect(
      normalizeEvaluationSubmit({
        recommendation: "yes",
        responses: [{ criterionId: "crit-1", score: 6, evidence: "ok" }],
      }),
    ).toMatchObject({ ok: false, criterionId: "crit-1" });
  });
});
