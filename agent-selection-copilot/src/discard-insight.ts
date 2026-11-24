import { AtsReaderError } from "./ats-reader-error.js";
import type { AtsSelectionReaders } from "./ats-readers.js";
import type { InsightStore } from "./insights/types.js";

export type DiscardInsightInput = {
  insightId: string;
  delegatedRecruiterId: string;
};

export type DiscardInsightOk = {
  ok: true;
  applicationId: string;
};

export type DiscardInsightErr = {
  ok: false;
  code: string;
  detail: string;
  status: number;
};

export type DiscardInsightResult = DiscardInsightOk | DiscardInsightErr;

export type DiscardInsightDeps = {
  insights: InsightStore;
  readers: AtsSelectionReaders;
};

/**
 * Clears the insight without ATS writes.
 * Requires a successful delegated getApplication (authz probe).
 */
export async function discardInsight(
  input: DiscardInsightInput,
  deps: DiscardInsightDeps,
): Promise<DiscardInsightResult> {
  const insight = await deps.insights.getById(input.insightId);
  if (insight === null) {
    return {
      ok: false,
      code: "insight_not_found",
      detail: "Insight não encontrado.",
      status: 404,
    };
  }

  try {
    await deps.readers.getApplication({
      applicationId: insight.applicationId,
      delegatedRecruiterId: input.delegatedRecruiterId,
    });
  } catch (error) {
    if (error instanceof AtsReaderError) {
      return {
        ok: false,
        code: "discard_forbidden",
        detail: "Sem permissão para descartar o insight desta inscrição.",
        status: 403,
      };
    }
    throw error;
  }

  await deps.insights.deleteById(insight.id);

  return {
    ok: true,
    applicationId: insight.applicationId,
  };
}
