import type { InsightRecommendation } from "./insights/types.js";

export type ConfirmInsightBody = {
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

export type DiscardInsightBody = {
  insightId: string;
  delegatedRecruiterId: string;
};

export type ParseBodyErr = {
  ok: false;
  error: { code: string; detail: string; status: number };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

const RECOMMENDATIONS = new Set([
  "strong_no",
  "no",
  "yes",
  "strong_yes",
]);

export function parseConfirmInsightBody(
  body: unknown,
): { ok: true; value: ConfirmInsightBody } | ParseBodyErr {
  if (!isRecord(body)) {
    return {
      ok: false,
      error: {
        code: "invalid_input",
        detail: "Body must be a JSON object",
        status: 400,
      },
    };
  }

  const insightId = asNonEmptyString(body.insightId);
  const delegatedRecruiterId = asNonEmptyString(body.delegatedRecruiterId);
  const recommendation = asNonEmptyString(body.recommendation);
  if (
    insightId === null ||
    delegatedRecruiterId === null ||
    recommendation === null ||
    !RECOMMENDATIONS.has(recommendation)
  ) {
    return {
      ok: false,
      error: {
        code: "invalid_input",
        detail:
          "insightId, delegatedRecruiterId and recommendation are required",
        status: 400,
      },
    };
  }

  if (!Array.isArray(body.responses)) {
    return {
      ok: false,
      error: {
        code: "invalid_input",
        detail: "responses must be an array",
        status: 400,
      },
    };
  }

  const responses: ConfirmInsightBody["responses"] = [];
  for (const row of body.responses) {
    if (!isRecord(row)) {
      return {
        ok: false,
        error: {
          code: "invalid_input",
          detail: "each response must be an object",
          status: 400,
        },
      };
    }
    const criterionId = asNonEmptyString(row.criterionId);
    const evidence =
      typeof row.evidence === "string" ? row.evidence : null;
    if (
      criterionId === null ||
      evidence === null ||
      typeof row.score !== "number"
    ) {
      return {
        ok: false,
        error: {
          code: "invalid_input",
          detail: "each response needs criterionId, score and evidence",
          status: 400,
        },
      };
    }
    responses.push({
      criterionId,
      score: row.score,
      evidence,
    });
  }

  const supersedesEvaluationId = asNonEmptyString(body.supersedesEvaluationId);

  return {
    ok: true,
    value: {
      insightId,
      delegatedRecruiterId,
      recommendation: recommendation as InsightRecommendation,
      responses,
      ...(supersedesEvaluationId !== null
        ? { supersedesEvaluationId }
        : {}),
    },
  };
}

export function parseDiscardInsightBody(
  body: unknown,
): { ok: true; value: DiscardInsightBody } | ParseBodyErr {
  if (!isRecord(body)) {
    return {
      ok: false,
      error: {
        code: "invalid_input",
        detail: "Body must be a JSON object",
        status: 400,
      },
    };
  }

  const insightId = asNonEmptyString(body.insightId);
  const delegatedRecruiterId = asNonEmptyString(body.delegatedRecruiterId);
  if (insightId === null || delegatedRecruiterId === null) {
    return {
      ok: false,
      error: {
        code: "invalid_input",
        detail: "insightId and delegatedRecruiterId are required",
        status: 400,
      },
    };
  }

  return {
    ok: true,
    value: { insightId, delegatedRecruiterId },
  };
}
