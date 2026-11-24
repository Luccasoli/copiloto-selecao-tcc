import type { SubmitEvaluationBody } from "../api/applications";
import type { EvaluationRecommendation } from "./types";

export type EvaluationSubmitInput = {
  recommendation: EvaluationRecommendation;
  responses: Array<{ criterionId: string; score: number; evidence: string }>;
  supersedesEvaluationId?: string;
};

export type NormalizeEvaluationSubmitResult =
  | { ok: true; body: SubmitEvaluationBody }
  | { ok: false; error: string; criterionId?: string };

/** Shared validation for classic form and submitEvaluation command (also reused by chat Confirm). */
export function normalizeEvaluationSubmit(
  input: EvaluationSubmitInput,
): NormalizeEvaluationSubmitResult {
  if (input.responses.length < 1) {
    return {
      ok: false,
      error: "Informe nota e evidência para todos os critérios da etapa atual.",
    };
  }
  const responses: SubmitEvaluationBody["responses"] = [];
  for (const response of input.responses) {
    if (response.score < 1 || response.score > 5 || !Number.isInteger(response.score)) {
      return {
        ok: false,
        error: "Cada critério precisa de nota inteira de 1 a 5.",
        criterionId: response.criterionId,
      };
    }
    const evidence = response.evidence.trim();
    if (evidence.length < 1) {
      return {
        ok: false,
        error: "Evidência é obrigatória em cada critério.",
        criterionId: response.criterionId,
      };
    }
    responses.push({
      criterionId: response.criterionId,
      score: response.score,
      evidence,
    });
  }
  const body: SubmitEvaluationBody = {
    recommendation: input.recommendation,
    responses,
  };
  if (input.supersedesEvaluationId) {
    body.supersedesEvaluationId = input.supersedesEvaluationId;
  }
  return { ok: true, body };
}
