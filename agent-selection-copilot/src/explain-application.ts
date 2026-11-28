import type { ApplicationDetail } from "./ats-types.js";
import { isScreeningStage, STAGE_NOT_SCREENING_ERROR } from "./ats-types.js";
import {
  buildEvaluationInsightCard,
  type EvaluationInsightCard,
} from "./insight-card.js";
import type { InsightStore } from "./insights/types.js";

export type ExplainApplicationFailure = {
  status: number;
  code: string;
  detail: string;
};

export type ExplainApplicationResult =
  | { ok: true; card: EvaluationInsightCard }
  | { ok: false; error: ExplainApplicationFailure };

export type ExplainApplicationInput = {
  jobId: string;
  applicationId: string;
  delegatedRecruiterId: string;
  application: ApplicationDetail;
};

export type ExplainApplicationDeps = {
  insights: InsightStore;
};

function resolveStageName(application: ApplicationDetail): string {
  const stage = application.job.hiringProcess.stages.find(
    (item) => item.id === application.currentStageId,
  );
  return stage?.name ?? application.currentStageId;
}

function buildExplanation(rationale: string): string {
  if (rationale.length > 0) {
    return `${rationale} Esta sugestão ainda não é avaliação oficial — use Confirmar no cartão para gravar.`;
  }
  return "A sugestão está pronta, mas sem justificativa registrada. Revise as notas no cartão; Confirmar grava a avaliação oficial.";
}

/**
 * Explicar (ticket 20): read-only explanation of a pronto insight for the
 * current stage + criteriaVersion. Never writes to ATS or re-runs LangGraph.
 */
export async function explainApplication(
  input: ExplainApplicationInput,
  deps: ExplainApplicationDeps,
): Promise<ExplainApplicationResult> {
  // Outside screening there is never a suggestion: say why, not "use Avaliar".
  if (!isScreeningStage(input.application)) {
    return { ok: false, error: { ...STAGE_NOT_SCREENING_ERROR } };
  }
  const stageId = input.application.currentStageId;
  const criteriaVersion = input.application.job.version;
  const insight = await deps.insights.get({
    applicationId: input.applicationId,
    stageId,
    criteriaVersion,
  });

  if (insight === null || insight.status !== "pronto") {
    return {
      ok: false,
      error: {
        status: 400,
        code: "explain_insight_not_ready",
        detail:
          "Não há sugestão pronta para esta inscrição. Use Avaliar antes de pedir a explicação.",
      },
    };
  }

  const rationale =
    insight.suggestedEvaluation?.recommendationRationale?.trim() ?? "";

  return {
    ok: true,
    card: buildEvaluationInsightCard({
      insight,
      jobId: input.jobId,
      applicationId: input.applicationId,
      delegatedRecruiterId: input.delegatedRecruiterId,
      candidate: {
        id: input.application.candidate.id,
        name: input.application.candidate.name,
      },
      stage: { id: stageId, name: resolveStageName(input.application) },
      assistantMessage: buildExplanation(rationale),
    }),
  };
}
