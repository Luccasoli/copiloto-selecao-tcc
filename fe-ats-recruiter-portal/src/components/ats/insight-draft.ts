import type {
  EvaluationInsightCard,
  SelectionChatCard,
  SelectionChatTurnDraft,
} from "@/lib/api/selection-copilot";

export type SuggestedEvaluation = NonNullable<
  EvaluationInsightCard["insight"]["suggestedEvaluation"]
>;

export type InsightConfirmDraft = {
  recommendation: SuggestedEvaluation["recommendation"];
  responses: Array<{
    criterionId: string;
    score: number;
    evidence: string;
  }>;
};

/** Original-text excerpt when the copilot located it; else the redacted quote. */
export function displayEvidence(response: SuggestedEvaluation["responses"][number]): string {
  return response.originalEvidence ?? response.evidence;
}

export function draftFromEvaluation(evaluation: SuggestedEvaluation): InsightConfirmDraft {
  return {
    recommendation: evaluation.recommendation,
    responses: evaluation.responses.map((response) => ({
      criterionId: response.criterionId,
      score: response.score,
      evidence: displayEvidence(response),
    })),
  };
}

/**
 * The suggestion "aceito, pode salvar" refers to: the latest suggestion card of
 * this application, if it is still ready, as the recruiter edited it (or as the
 * copilot suggested it, when untouched). Null when there is nothing to confirm.
 */
export function openSuggestionDraft(
  messages: ReadonlyArray<{ role: string; card?: SelectionChatCard }>,
  applicationId: string,
  edited: ReadonlyMap<string, InsightConfirmDraft>,
): SelectionChatTurnDraft | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const card = messages[index]?.card;
    if (
      card === undefined ||
      card.kind !== "evaluation_insight" ||
      card.scope.applicationId !== applicationId
    ) {
      continue;
    }
    const evaluation = card.insight.suggestedEvaluation;
    if (card.insight.status !== "pronto" || evaluation === null) {
      return null;
    }
    const draft = edited.get(card.insight.id) ?? draftFromEvaluation(evaluation);
    return { insightId: card.insight.id, ...draft };
  }
  return null;
}
