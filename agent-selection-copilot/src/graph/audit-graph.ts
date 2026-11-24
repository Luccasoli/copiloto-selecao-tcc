import { createHash } from "node:crypto";

import { Annotation, END, START, StateGraph } from "@langchain/langgraph";

import type { InsightCost, InsightSuggestedEvaluation } from "../insights/types.js";
import { COPILOT_ATTR, SpanKind, withSpan } from "../telemetry/spans.js";
import { compareAuditBranches, type AuditComparison } from "./audit-comparator.js";
import type { EvaluationGraph } from "./evaluation-graph.js";
import type { EvaluationGraphRunInput } from "./types.js";

/**
 * Audit topology (ticket 30): the `original` and `blind` branches run the full
 * evaluation independently (fan-out) and a deterministic comparator joins them
 * (fan-in). The blind branch reuses the Avaliar result when one is given.
 * No node writes to the ATS.
 */

export type AuditBranchResult = {
  suggestedEvaluation: InsightSuggestedEvaluation;
  cost: InsightCost;
  latencyMs: number;
};

export type CachedBlindResult = {
  suggestedEvaluation: InsightSuggestedEvaluation;
  cost: InsightCost;
};

export type AuditGraphResult = {
  original: AuditBranchResult;
  blind: AuditBranchResult & { reused: boolean };
  comparison: AuditComparison;
};

export type AuditGraph = {
  /** Blind-branch hash (matches the Avaliar insight) and both branches combined. */
  inputsHash(input: EvaluationGraphRunInput): { blind: string; audit: string };
  run(input: {
    evaluation: EvaluationGraphRunInput;
    cachedBlind?: CachedBlindResult | null;
  }): Promise<AuditGraphResult>;
};

const AuditState = Annotation.Root({
  evaluation: Annotation<EvaluationGraphRunInput>,
  cachedBlind: Annotation<CachedBlindResult | null>,
  original: Annotation<AuditBranchResult | null>,
  blind: Annotation<(AuditBranchResult & { reused: boolean }) | null>,
  comparison: Annotation<AuditComparison | null>,
});

async function timed(graph: EvaluationGraph, input: EvaluationGraphRunInput): Promise<AuditBranchResult> {
  const startedAt = performance.now();
  const result = await graph.run(input);
  return { ...result, latencyMs: performance.now() - startedAt };
}

export function createAuditGraph(input: {
  originalGraph: EvaluationGraph;
  blindGraph: EvaluationGraph;
}): AuditGraph {
  if (input.originalGraph.redactionVersion !== null) {
    throw new Error("Audit original branch must not redact");
  }
  if (input.blindGraph.redactionVersion === null) {
    throw new Error("Audit blind branch must redact");
  }

  const compiled = new StateGraph(AuditState)
    .addNode("original_branch", (state) =>
      withSpan("original_branch", SpanKind.CHAIN, { [COPILOT_ATTR.mode]: "original" }, async () => ({
        original: await timed(input.originalGraph, state.evaluation),
      })),
    )
    .addNode("blind_branch", (state) =>
      withSpan(
        "blind_branch",
        SpanKind.CHAIN,
        { [COPILOT_ATTR.mode]: "blind", [COPILOT_ATTR.reused]: state.cachedBlind !== null },
        async () => ({
          blind:
            state.cachedBlind !== null
              ? { ...state.cachedBlind, latencyMs: 0, reused: true }
              : { ...(await timed(input.blindGraph, state.evaluation)), reused: false },
        }),
      ),
    )
    .addNode("compare", (state) =>
      withSpan("compare", SpanKind.CHAIN, {}, (span) => {
        const comparison = compareAuditBranches({
          original: state.original!.suggestedEvaluation,
          blind: state.blind!.suggestedEvaluation,
        });
        span.setAttributes({
          "copilot.audit.threshold": comparison.threshold,
          "copilot.audit.max_abs_delta": comparison.maxAbsDelta,
          "copilot.audit.divergent_count": comparison.divergentCount,
          "copilot.audit.recommendation_changed": comparison.recommendation.changed,
          "copilot.audit.recommendation_original": comparison.recommendation.original,
          "copilot.audit.recommendation_blind": comparison.recommendation.blind,
          [COPILOT_ATTR.alertCount]: comparison.alerts.length,
        });
        return { comparison };
      }),
    )
    .addEdge(START, "original_branch")
    .addEdge(START, "blind_branch")
    .addEdge(["original_branch", "blind_branch"], "compare")
    .addEdge("compare", END)
    .compile();

  return {
    inputsHash(evaluation) {
      const blind = input.blindGraph.inputsHash(evaluation);
      const original = input.originalGraph.inputsHash(evaluation);
      const audit = createHash("sha256").update(`${original}|${blind}`).digest("hex").slice(0, 16);
      return { blind, audit };
    },
    async run(runInput) {
      const state = await compiled.invoke({
        evaluation: runInput.evaluation,
        cachedBlind: runInput.cachedBlind ?? null,
        original: null,
        blind: null,
        comparison: null,
      });
      if (state.original === null || state.blind === null || state.comparison === null) {
        throw new Error("Audit graph finished without both branches and a comparison");
      }
      return { original: state.original, blind: state.blind, comparison: state.comparison };
    },
  };
}
