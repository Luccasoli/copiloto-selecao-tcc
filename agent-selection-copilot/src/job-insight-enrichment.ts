import type { RowInsightEnrichment } from "./application-list-card.js";
import {
  insightListLabel,
  pickInsightForApplication,
} from "./insight-list-label.js";
import type { InsightStore } from "./insights/types.js";

const INSIGHT_NL_PATTERNS: RegExp[] = [
  /\binsight/i,
  /\bsugest[aã]o/i,
  /\brecomenda/i,
  /\bpor\s+que\b/i,
];

/** True when queue NL likely needs ready-insight rationales (not just labels). */
export function messageAsksAboutInsights(message: string): boolean {
  const normalized = message.trim();
  if (normalized.length === 0) {
    return false;
  }
  return INSIGHT_NL_PATTERNS.some((pattern) => pattern.test(normalized));
}

/**
 * Per-application insight labels for the current MCP page only, keyed like
 * Explicar (stage + criteriaVersion). Rationales only when NL asks about insights.
 */
export async function loadJobInsightEnrichment(
  insights: InsightStore | null | undefined,
  jobId: string,
  criteriaVersion: number,
  applications: Array<{ id: string; currentStageId: string }>,
  options?: { includeRationales?: boolean },
): Promise<Map<string, RowInsightEnrichment>> {
  const byApplication = new Map<string, RowInsightEnrichment>();
  if (insights == null || applications.length === 0) {
    return byApplication;
  }

  const includeRationales = options?.includeRationales === true;
  const listed = await insights.listByJob(jobId, {
    applicationIds: applications.map((application) => application.id),
  });

  for (const application of applications) {
    const picked = pickInsightForApplication(listed, application.id, {
      stageId: application.currentStageId,
      criteriaVersion,
    });
    if (picked === null) {
      continue;
    }
    byApplication.set(application.id, {
      label: insightListLabel(picked),
      rationale:
        includeRationales && picked.status === "pronto"
          ? picked.suggestedEvaluation?.recommendationRationale?.trim() || null
          : null,
    });
  }

  return byApplication;
}
