import type {
  ConsistencyNodeResult,
  ConsolidatorNodeResult,
  CriterionNodeResult,
  EvaluationGraphInput,
} from "./types.js";

export type EvaluationGraphLlm = {
  /** Model + sampling + prompts identity; insights are reused only under the same key. */
  readonly configKey?: string;
  scoreCriteria(input: EvaluationGraphInput): Promise<CriterionNodeResult>;
  checkConsistency(
    input: EvaluationGraphInput & { responses: CriterionNodeResult["responses"] },
  ): Promise<ConsistencyNodeResult>;
  consolidate(
    input: EvaluationGraphInput & {
      responses: CriterionNodeResult["responses"];
      alerts: ConsistencyNodeResult["alerts"];
    },
  ): Promise<ConsolidatorNodeResult>;
};
