import type { InsightRecord, InsightRecommendation } from "./insights/types.js";

const RECOMMENDATION_LABEL: Record<InsightRecommendation, string> = {
  strong_no: "Forte não",
  no: "Não",
  yes: "Sim",
  strong_yes: "Forte sim",
};

/** Short label for application_list insight column (ticket 20). */
export function insightListLabel(insight: InsightRecord): string {
  switch (insight.status) {
    case "analisando":
      return "Analisando";
    case "falha":
      return "Falha";
    case "confirmando":
      return "Confirmando";
    case "confirmado":
      return "Confirmado";
    case "reprovado_na_triagem":
      return "Reprovado na triagem";
    case "pronto": {
      const recommendation = insight.suggestedEvaluation?.recommendation;
      if (recommendation === undefined) {
        return "Pronto";
      }
      return RECOMMENDATION_LABEL[recommendation];
    }
    default: {
      const _exhaustive: never = insight.status;
      return _exhaustive;
    }
  }
}

export type InsightStageMatch = {
  stageId: string;
  criteriaVersion: number;
};

/**
 * Prefer pronto for the application on the given stage+criteriaVersion
 * (same key Explicar uses); otherwise newest matching insight; else null.
 */
export function pickInsightForApplication(
  insights: InsightRecord[],
  applicationId: string,
  match: InsightStageMatch,
): InsightRecord | null {
  const forApp = insights.filter(
    (row) =>
      row.applicationId === applicationId &&
      row.stageId === match.stageId &&
      row.criteriaVersion === match.criteriaVersion,
  );
  if (forApp.length === 0) {
    return null;
  }
  const ready = forApp.find((row) => row.status === "pronto");
  if (ready !== undefined) {
    return ready;
  }
  return forApp[0] ?? null;
}
