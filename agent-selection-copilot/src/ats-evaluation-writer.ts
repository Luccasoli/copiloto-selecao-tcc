import type { AtsMcpClient } from "./ats-mcp-client.js";
import type { InsightRecommendation } from "./insights/types.js";

export type SubmitEvaluationArgs = {
  applicationId: string;
  expectedVersion: number;
  recommendation: InsightRecommendation;
  responses: Array<{
    criterionId: string;
    score: number;
    evidence: string;
  }>;
  delegatedRecruiterId: string;
  /** Stable across Confirm retries for the same insight. */
  idempotencyKey?: string;
  supersedesEvaluationId?: string;
};

export type SubmitEvaluationResult =
  | { ok: true; evaluationId: string }
  | { ok: false; code: string };

export type AtsEvaluationWriter = {
  submitEvaluation(input: SubmitEvaluationArgs): Promise<SubmitEvaluationResult>;
};

export type CreateAtsEvaluationWriterInput = {
  client: AtsMcpClient;
};

type McpEvaluationValue = {
  id: string;
};

export function createAtsEvaluationWriter(
  input: CreateAtsEvaluationWriterInput,
): AtsEvaluationWriter {
  const { client } = input;
  return {
    async submitEvaluation(args) {
      const result = await client.callTool<McpEvaluationValue>({
        name: "submitEvaluation",
        arguments: {
          applicationId: args.applicationId,
          expectedVersion: args.expectedVersion,
          recommendation: args.recommendation,
          responses: args.responses,
          ...(args.supersedesEvaluationId !== undefined
            ? { supersedesEvaluationId: args.supersedesEvaluationId }
            : {}),
        },
        delegatedRecruiterId: args.delegatedRecruiterId,
        mutating: true,
        ...(args.idempotencyKey !== undefined
          ? { idempotencyKey: args.idempotencyKey }
          : {}),
      });
      if (!result.ok) {
        return { ok: false, code: result.code };
      }
      if (typeof result.value.id !== "string" || result.value.id.length < 1) {
        return { ok: false, code: "mcp_error" };
      }
      return { ok: true, evaluationId: result.value.id };
    },
  };
}
