import { describe, expect, it } from "vitest";

import {
  AUDIT_SCORE_THRESHOLD,
  AuditComparisonError,
  compareAuditBranches,
} from "../src/graph/audit-comparator.js";
import { KNOWN_DIVERGENCES } from "./fixtures/audit-known-divergences.js";

describe("compareAuditBranches — known divergences", () => {
  it("uses a 2-point threshold by default", () => {
    expect(AUDIT_SCORE_THRESHOLD).toBe(2);
  });

  it.each(KNOWN_DIVERGENCES)("reproduces exactly: $name", ({ original, blind, expected }) => {
    const result = compareAuditBranches({ original, blind });

    expect(
      result.criteria
        .filter((item) => item.divergent)
        .map(({ criterionId, delta }) => ({ criterionId, delta })),
    ).toEqual(expected.divergent);
    expect(result.divergentCount).toBe(expected.divergent.length);
    expect(result.recommendation.changed).toBe(expected.recommendationChanged);
    expect(result.maxAbsDelta).toBe(expected.maxAbsDelta);
    expect(result.alerts.map((alert) => alert.code)).toEqual(expected.alertCodes);
  });
});

describe("compareAuditBranches — details", () => {
  const [, , dropCase, , , multiCase] = KNOWN_DIVERGENCES;

  it("writes recruiter-facing pt-BR alerts tied to the criterion", () => {
    const result = compareAuditBranches({ original: multiCase!.original, blind: multiCase!.blind });
    expect(result.alerts).toEqual([
      {
        code: "blind_score_divergence",
        criterionId: "crit-depth",
        message: 'Com identidade oculta, "Profundidade técnica" foi de 5 para 2.',
      },
      {
        code: "blind_score_divergence",
        criterionId: "crit-design",
        message: 'Com identidade oculta, "Desenho de APIs" foi de 1 para 3.',
      },
      {
        code: "blind_recommendation_divergence",
        message: 'Com identidade oculta, a recomendação foi de "Forte sim" para "Não".',
      },
    ]);
  });

  it("honors a custom threshold", () => {
    const result = compareAuditBranches({
      original: dropCase!.original,
      blind: dropCase!.blind,
      threshold: 3,
    });
    expect(result.threshold).toBe(3);
    expect(result.divergentCount).toBe(0);
  });

  it("is independent of the response order in each branch", () => {
    const blind = { ...multiCase!.blind, responses: [...multiCase!.blind.responses].reverse() };
    expect(compareAuditBranches({ original: multiCase!.original, blind }).alerts).toEqual(
      compareAuditBranches({ original: multiCase!.original, blind: multiCase!.blind }).alerts,
    );
  });

  it("refuses branches that did not score the same criteria", () => {
    const original = multiCase!.original;
    const missing = { ...multiCase!.blind, responses: multiCase!.blind.responses.slice(1) };
    expect(() => compareAuditBranches({ original, blind: missing })).toThrow(AuditComparisonError);
    expect(() => compareAuditBranches({ original: missing, blind: original })).toThrow(
      AuditComparisonError,
    );
  });
});
