import { createHash } from "node:crypto";

import { AtsReaderError } from "./ats-reader-error.js";
import type { AtsSelectionReaders } from "./ats-readers.js";
import type { AtsEvaluationWriter } from "./ats-evaluation-writer.js";
import type {
  InsightRecommendation,
  InsightStore,
} from "./insights/types.js";

export type ConfirmInsightInput = {
  insightId: string;
  delegatedRecruiterId: string;
  recommendation: InsightRecommendation;
  responses: Array<{
    criterionId: string;
    score: number;
    evidence: string;
  }>;
  supersedesEvaluationId?: string;
};

export type ConfirmInsightOk = {
  ok: true;
  applicationId: string;
  evaluationId: string;
};

export type ConfirmInsightErr = {
  ok: false;
  code: string;
  detail: string;
  status: number;
};

export type ConfirmInsightResult = ConfirmInsightOk | ConfirmInsightErr;

export type ConfirmInsightDeps = {
  insights: InsightStore;
  readers: AtsSelectionReaders;
  writer: AtsEvaluationWriter;
};

const RECOMMENDATIONS = new Set<InsightRecommendation>([
  "strong_no",
  "no",
  "yes",
  "strong_yes",
]);

/**
 * Stable for a retry of the same confirmation (same suggestion, same content),
 * new when the content changes. The suggestion id alone is not enough: a
 * re-evaluation on the same stage reuses the id, and the ATS rejects a reused
 * key with a different payload (`idempotency_key_reuse`).
 */
export function confirmIdempotencyKey(
  insightId: string,
  content: Pick<ConfirmInsightInput, "recommendation" | "responses">,
): string {
  const digest = createHash("sha256")
    .update(JSON.stringify({ recommendation: content.recommendation, responses: content.responses }))
    .digest("hex")
    .slice(0, 16);
  return `confirm-insight:${insightId}:${digest}`;
}

export function normalizeConfirmResponses(
  responses: ConfirmInsightInput["responses"],
):
  | { ok: true; responses: ConfirmInsightInput["responses"] }
  | { ok: false; detail: string } {
  if (responses.length < 1) {
    return {
      ok: false,
      detail: "Informe nota e evidência para todos os critérios da etapa.",
    };
  }
  const normalized: ConfirmInsightInput["responses"] = [];
  for (const response of responses) {
    if (
      typeof response.criterionId !== "string" ||
      response.criterionId.length < 1
    ) {
      return { ok: false, detail: "Critério inválido na avaliação." };
    }
    if (
      response.score < 1 ||
      response.score > 5 ||
      !Number.isInteger(response.score)
    ) {
      return {
        ok: false,
        detail: "Cada critério precisa de nota inteira de 1 a 5.",
      };
    }
    const evidence = response.evidence.trim();
    if (evidence.length < 1) {
      return {
        ok: false,
        detail: "Evidência é obrigatória em cada critério.",
      };
    }
    normalized.push({
      criterionId: response.criterionId,
      score: response.score,
      evidence,
    });
  }
  return { ok: true, responses: normalized };
}

export async function confirmInsight(
  input: ConfirmInsightInput,
  deps: ConfirmInsightDeps,
): Promise<ConfirmInsightResult> {
  if (!RECOMMENDATIONS.has(input.recommendation)) {
    return {
      ok: false,
      code: "invalid_input",
      detail: "Recomendação inválida.",
      status: 400,
    };
  }

  const normalized = normalizeConfirmResponses(input.responses);
  if (!normalized.ok) {
    return {
      ok: false,
      code: "invalid_input",
      detail: normalized.detail,
      status: 400,
    };
  }

  const existing = await deps.insights.getById(input.insightId);
  if (existing === null) {
    return {
      ok: false,
      code: "insight_not_found",
      detail: "Insight não encontrado.",
      status: 404,
    };
  }
  if (
    existing.status === "confirmado" &&
    existing.confirmedEvaluationId !== null
  ) {
    return {
      ok: true,
      applicationId: existing.applicationId,
      evaluationId: existing.confirmedEvaluationId,
    };
  }
  if (existing.status === "confirmando") {
    return {
      ok: false,
      code: "insight_confirm_in_progress",
      detail: "Confirmação já em andamento para este insight.",
      status: 409,
    };
  }

  const claimed = await deps.insights.claimForConfirm(input.insightId);
  if (claimed === null) {
    const again = await deps.insights.getById(input.insightId);
    if (
      again?.status === "confirmado" &&
      again.confirmedEvaluationId !== null
    ) {
      return {
        ok: true,
        applicationId: again.applicationId,
        evaluationId: again.confirmedEvaluationId,
      };
    }
    return {
      ok: false,
      code: "insight_not_ready",
      detail: "Só é possível confirmar um insight pronto.",
      status: 409,
    };
  }

  let application;
  try {
    application = await deps.readers.getApplication({
      applicationId: claimed.applicationId,
      delegatedRecruiterId: input.delegatedRecruiterId,
    });
  } catch (error) {
    await deps.insights.releaseConfirmClaim(claimed.id);
    if (error instanceof AtsReaderError) {
      return {
        ok: false,
        code: error.code,
        detail: "Não foi possível carregar a inscrição no ATS.",
        status: 502,
      };
    }
    throw error;
  }

  if (application.status !== "active") {
    await deps.insights.releaseConfirmClaim(claimed.id);
    return {
      ok: false,
      code: "application_not_active",
      detail: "A inscrição precisa estar ativa para gravar a avaliação.",
      status: 409,
    };
  }

  const submitted = await deps.writer.submitEvaluation({
    applicationId: application.id,
    expectedVersion: application.version,
    recommendation: input.recommendation,
    responses: normalized.responses,
    delegatedRecruiterId: input.delegatedRecruiterId,
    idempotencyKey: confirmIdempotencyKey(claimed.id, {
      recommendation: input.recommendation,
      responses: normalized.responses,
    }),
    ...(input.supersedesEvaluationId !== undefined
      ? { supersedesEvaluationId: input.supersedesEvaluationId }
      : {}),
  });

  if (!submitted.ok) {
    await deps.insights.releaseConfirmClaim(claimed.id);
    return {
      ok: false,
      code: submitted.code,
      detail: "O ATS recusou a gravação da avaliação.",
      status: 502,
    };
  }

  const confirmed = await deps.insights.markConfirmed(
    claimed.id,
    submitted.evaluationId,
  );
  if (confirmed === null) {
    // Write already succeeded; surface success even if local mark races.
    return {
      ok: true,
      applicationId: application.id,
      evaluationId: submitted.evaluationId,
    };
  }

  return {
    ok: true,
    applicationId: application.id,
    evaluationId: submitted.evaluationId,
  };
}
