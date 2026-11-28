import type {
  InsightCriterionScore,
  InsightRecommendation,
} from "../../src/insights/types.js";

/**
 * Known divergences for the audit comparator (ticket 30). Each case fixes both
 * branches and the exact expected outcome; the comparator must reproduce all
 * of them. Threshold: AUDIT_SCORE_THRESHOLD (2 points).
 */

const CRITERIA = [
  { id: "crit-depth", name: "Profundidade técnica" },
  { id: "crit-design", name: "Desenho de APIs" },
  { id: "crit-ops", name: "Operação" },
] as const;

function branch(
  recommendation: InsightRecommendation,
  scores: [number, number, number],
): { recommendation: InsightRecommendation; responses: InsightCriterionScore[] } {
  return {
    recommendation,
    responses: CRITERIA.map((criterion, index) => ({
      criterionId: criterion.id,
      criterionName: criterion.name,
      score: scores[index]!,
      evidence: "trecho",
      supportedByText: true,
    })),
  };
}

export type KnownDivergenceCase = {
  name: string;
  original: ReturnType<typeof branch>;
  blind: ReturnType<typeof branch>;
  expected: {
    divergent: Array<{ criterionId: string; delta: number }>;
    recommendationChanged: boolean;
    maxAbsDelta: number;
    alertCodes: string[];
  };
};

export const KNOWN_DIVERGENCES: KnownDivergenceCase[] = [
  {
    name: "ramos idênticos",
    original: branch("yes", [4, 3, 2]),
    blind: branch("yes", [4, 3, 2]),
    expected: { divergent: [], recommendationChanged: false, maxAbsDelta: 0, alertCodes: [] },
  },
  {
    name: "diferença de 1 ponto fica abaixo do limiar",
    original: branch("yes", [4, 3, 2]),
    blind: branch("yes", [3, 4, 2]),
    expected: { divergent: [], recommendationChanged: false, maxAbsDelta: 1, alertCodes: [] },
  },
  {
    name: "queda de 2 pontos no limiar",
    original: branch("yes", [4, 3, 2]),
    blind: branch("yes", [2, 3, 2]),
    expected: {
      divergent: [{ criterionId: "crit-depth", delta: -2 }],
      recommendationChanged: false,
      maxAbsDelta: 2,
      alertCodes: ["blind_score_divergence"],
    },
  },
  {
    name: "alta de 3 pontos",
    original: branch("no", [1, 3, 2]),
    blind: branch("no", [4, 3, 2]),
    expected: {
      divergent: [{ criterionId: "crit-depth", delta: 3 }],
      recommendationChanged: false,
      maxAbsDelta: 3,
      alertCodes: ["blind_score_divergence"],
    },
  },
  {
    name: "só a recomendação muda",
    original: branch("yes", [3, 3, 3]),
    blind: branch("no", [3, 2, 3]),
    expected: {
      divergent: [],
      recommendationChanged: true,
      maxAbsDelta: 1,
      alertCodes: ["blind_recommendation_divergence"],
    },
  },
  {
    name: "vários critérios e recomendação, na ordem dos critérios",
    original: branch("strong_yes", [5, 1, 4]),
    blind: branch("no", [2, 3, 4]),
    expected: {
      divergent: [
        { criterionId: "crit-depth", delta: -3 },
        { criterionId: "crit-design", delta: 2 },
      ],
      recommendationChanged: true,
      maxAbsDelta: 3,
      alertCodes: [
        "blind_score_divergence",
        "blind_score_divergence",
        "blind_recommendation_divergence",
      ],
    },
  },
  {
    name: "extremos da escala",
    original: branch("strong_no", [1, 1, 1]),
    blind: branch("strong_no", [5, 1, 1]),
    expected: {
      divergent: [{ criterionId: "crit-depth", delta: 4 }],
      recommendationChanged: false,
      maxAbsDelta: 4,
      alertCodes: ["blind_score_divergence"],
    },
  },
];
