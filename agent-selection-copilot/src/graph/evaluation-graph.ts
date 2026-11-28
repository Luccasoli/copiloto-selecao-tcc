import { createHash } from "node:crypto";

import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import type { Span } from "@opentelemetry/api";

import type { InsightCost } from "../insights/types.js";
import { LlmProviderError } from "../llm/llm-provider-error.js";
import { COPILOT_ATTR, SpanKind, withContentAllowed, withSpan } from "../telemetry/spans.js";
import type { EvaluationGraphLlm } from "./evaluation-llm.js";
import { type EvidenceSource, locateEvidence } from "./evidence-locator.js";
import { REDACTION_VERSION, redact, type RedactionKind, type RedactResult } from "./redact.js";
import type {
  EvaluationGraphInput,
  EvaluationGraphResult,
  EvaluationGraphRunInput,
  StageCriterion,
} from "./types.js";
import type {
  InsightAlert,
  InsightCriterionScore,
  InsightRecommendation,
} from "../insights/types.js";

const EMPTY_COST: InsightCost = {
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
};

function addCost(left: InsightCost, right: InsightCost): InsightCost {
  return {
    promptTokens: left.promptTokens + right.promptTokens,
    completionTokens: left.completionTokens + right.completionTokens,
    totalTokens: left.totalTokens + right.totalTokens,
  };
}

/** Keep first score per criterionId; drop unknown ids later via assert. */
export function dedupeCriterionResponses(
  responses: InsightCriterionScore[],
): InsightCriterionScore[] {
  const seen = new Set<string>();
  const deduped: InsightCriterionScore[] = [];
  for (const response of responses) {
    if (seen.has(response.criterionId)) {
      continue;
    }
    seen.add(response.criterionId);
    deduped.push(response);
  }
  return deduped;
}

/** Require exactly one score per input criterionId (no extras, no gaps). */
export function assertCriterionResponseCoverage(
  criteria: StageCriterion[],
  responses: InsightCriterionScore[],
): void {
  const expectedIds = criteria.map((criterion) => criterion.id);
  const expected = new Set(expectedIds);
  const seen = new Set<string>();

  for (const response of responses) {
    if (!expected.has(response.criterionId)) {
      throw new LlmProviderError(
        `Unknown criterionId in Critério response: ${response.criterionId}`,
      );
    }
    if (seen.has(response.criterionId)) {
      throw new LlmProviderError(
        `Duplicate criterionId in Critério response: ${response.criterionId}`,
      );
    }
    seen.add(response.criterionId);
  }

  for (const criterionId of expectedIds) {
    if (!seen.has(criterionId)) {
      throw new LlmProviderError(
        `Missing Critério score for criterion ${criterionId}`,
      );
    }
  }
}

const GraphState = Annotation.Root({
  criteria: Annotation<StageCriterion[]>,
  // Original texts + identity: read only by `redact`.
  candidate: Annotation<EvaluationGraphRunInput["candidate"]>,
  resumeSnapshot: Annotation<string>,
  screeningAnswers: Annotation<Array<{ prompt: string; answer: string }>>,
  jobTitle: Annotation<string>,
  // The only candidate text the LLM roles read (redacted in `blind` mode).
  llmView: Annotation<EvaluationGraphInput>,
  resumeRedaction: Annotation<RedactResult | null>,
  screeningRedactions: Annotation<RedactResult[]>,
  responses: Annotation<InsightCriterionScore[]>,
  alerts: Annotation<InsightAlert[]>,
  recommendation: Annotation<InsightRecommendation | null>,
  recommendationRationale: Annotation<string>,
  cost: Annotation<InsightCost>,
});

/**
 * Topology + state contract of the evaluation graph (ticket 35). Bump when
 * nodes, edges or what a node reads/writes change: it enters the reuse key.
 */
export const EVALUATION_GRAPH_VERSION = "graph-v1";

export type EvaluationGraph = {
  readonly ready: true;
  /** Redactor version applied before Critério (ticket 29); null = not redacted. */
  readonly redactionVersion: string | null;
  /** From the LLM (model, sampling, prompts); null when the LLM does not declare it. */
  readonly configKey: string | null;
  /**
   * Hash of the graph version + the exact text the LLM roles read (the
   * redacted view in `blind`). Same hash → same inputs; enters the reuse key.
   */
  inputsHash(input: EvaluationGraphRunInput): string;
  run(input: EvaluationGraphRunInput): Promise<EvaluationGraphResult>;
};

/**
 * `blind` (product default, ticket 29) redacts identity before Critério.
 * `original` keeps the text as is — only the audit's comparison branch
 * (ticket 30) uses it; it never feeds the Avaliar card.
 */
export type EvaluationGraphMode = "blind" | "original";

export type CreateEvaluationGraphInput = {
  llm: EvaluationGraphLlm;
  mode?: EvaluationGraphMode;
};

/** Counts only (never the replaced text), e.g. `copilot.redactions.name`. */
function redactionCounts(results: RedactResult[]): Record<string, number> {
  const counts: Record<string, number> = { "copilot.redactions.total": 0 };
  for (const result of results) {
    for (const item of result.redactions) {
      const key = `copilot.redactions.${item.kind satisfies RedactionKind}`;
      counts[key] = (counts[key] ?? 0) + 1;
      counts["copilot.redactions.total"]! += 1;
    }
  }
  return counts;
}

/** No-op view: same shape as a redaction, so evidence lookup works unchanged. */
function unredacted(text: string): RedactResult {
  return { text, redactions: [], version: "none" };
}

/** What the LLM roles read; `redact` node and `inputsHash` share it. */
function buildView(mode: EvaluationGraphMode, input: EvaluationGraphRunInput) {
  const known = { name: input.candidate.name, email: input.candidate.email };
  const view = (text: string) => (mode === "blind" ? redact({ text, known }) : unredacted(text));
  const resumeRedaction = view(input.resumeSnapshot);
  const screeningRedactions = input.screeningAnswers.map((item) => view(item.answer));
  const llmView: EvaluationGraphInput = {
    criteria: input.criteria,
    resumeSnapshot: resumeRedaction.text,
    screeningAnswers: input.screeningAnswers.map((item, index) => ({
      prompt: item.prompt,
      answer: screeningRedactions[index]!.text,
    })),
    jobTitle: input.jobTitle,
  };
  return { resumeRedaction, screeningRedactions, llmView };
}

export function hashInputs(llmView: EvaluationGraphInput): string {
  return createHash("sha256")
    .update(JSON.stringify({ graph: EVALUATION_GRAPH_VERSION, llmView }))
    .digest("hex")
    .slice(0, 16);
}

export function createEvaluationGraph(
  input: CreateEvaluationGraphInput,
): EvaluationGraph {
  const { llm } = input;
  const mode = input.mode ?? "blind";

  const workflow = new StateGraph(GraphState)
    .addNode("redact", (state) =>
      withSpan("redact", SpanKind.CHAIN, { [COPILOT_ATTR.mode]: mode }, (span) => {
        // Deterministic, no LLM: from here on the roles read only `llmView`.
        const { resumeRedaction, screeningRedactions, llmView } = buildView(mode, state);
        span.setAttributes(redactionCounts([resumeRedaction, ...screeningRedactions]));
        span.setAttribute(COPILOT_ATTR.inputsHash, hashInputs(llmView));
        return { resumeRedaction, screeningRedactions, llmView };
      }),
    )
    .addNode("criterion", (state) =>
      withSpan("criterion", SpanKind.CHAIN, { [COPILOT_ATTR.role]: "criterion" }, async (span) => {
        const scored = await llm.scoreCriteria(state.llmView);
        const responses = dedupeCriterionResponses(scored.responses);
        assertCriterionResponseCoverage(state.criteria, responses);
        span.setAttributes({
          [COPILOT_ATTR.scores]: responses.map((response) => response.score),
          [COPILOT_ATTR.totalTokens]: scored.cost.totalTokens,
        });
        return {
          responses,
          cost: addCost(state.cost, scored.cost),
        };
      }),
    )
    .addNode("consistency", (state) =>
      withSpan("consistency", SpanKind.CHAIN, { [COPILOT_ATTR.role]: "consistency" }, async (span) => {
        const checked = await llm.checkConsistency({
          ...state.llmView,
          responses: state.responses,
        });
        span.setAttributes({
          [COPILOT_ATTR.alertCount]: checked.alerts.length,
          [COPILOT_ATTR.totalTokens]: checked.cost.totalTokens,
        });
        return {
          alerts: checked.alerts,
          cost: addCost(state.cost, checked.cost),
        };
      }),
    )
    .addNode("consolidator", (state) =>
      withSpan("consolidator", SpanKind.CHAIN, { [COPILOT_ATTR.role]: "consolidator" }, async (span) => {
        const consolidated = await llm.consolidate({
          ...state.llmView,
          responses: state.responses,
          alerts: state.alerts,
        });
        span.setAttributes({
          [COPILOT_ATTR.recommendation]: consolidated.recommendation,
          [COPILOT_ATTR.totalTokens]: consolidated.cost.totalTokens,
        });
        // Consolidador chooses recommendation + short rationale — never rewrites Critério scores.
        return {
          recommendation: consolidated.recommendation,
          recommendationRationale: consolidated.recommendationRationale.trim(),
          cost: addCost(state.cost, consolidated.cost),
        };
      }),
    )
    .addNode("locate_evidence", (state) =>
      withSpan("locate_evidence", SpanKind.CHAIN, {}, (span) => {
        // Runs after the last LLM role, so no role ever sees original text.
        const sources: EvidenceSource[] = [];
        if (state.resumeRedaction !== null) {
          sources.push({ original: state.resumeSnapshot, redaction: state.resumeRedaction });
        }
        state.screeningRedactions.forEach((redaction, index) => {
          sources.push({ original: state.screeningAnswers[index]!.answer, redaction });
        });
        const responses = state.responses.map((response) => ({
          ...response,
          originalEvidence: response.supportedByText
            ? locateEvidence(response.evidence, sources)
            : null,
        }));
        span.setAttribute(
          COPILOT_ATTR.evidenceLocated,
          responses.filter((response) => response.originalEvidence != null).length,
        );
        return { responses };
      }),
    )
    .addEdge(START, "redact")
    .addEdge("redact", "criterion")
    .addEdge("criterion", "consistency")
    .addEdge("consistency", "consolidator")
    .addEdge("consolidator", "locate_evidence")
    .addEdge("locate_evidence", END);

  const compiled = workflow.compile();

  const redactionVersion = mode === "blind" ? REDACTION_VERSION : null;
  const configKey = llm.configKey ?? null;

  return {
    ready: true,
    redactionVersion,
    configKey,
    inputsHash: (graphInput) => hashInputs(buildView(mode, graphInput).llmView),
    run(graphInput) {
      // One span per graph run; only the blind view may ever carry text (ticket 33).
      return withSpan(
        "evaluation_graph",
        SpanKind.CHAIN,
        {
          [COPILOT_ATTR.mode]: mode,
          [COPILOT_ATTR.redactionVersion]: redactionVersion,
          [COPILOT_ATTR.configKey]: configKey,
          [COPILOT_ATTR.graphVersion]: EVALUATION_GRAPH_VERSION,
        },
        (span) => withContentAllowed(mode === "blind", () => runGraph(graphInput, span)),
      );
    },
  };

  async function runGraph(
    graphInput: EvaluationGraphRunInput,
    span: Span,
  ): Promise<EvaluationGraphResult> {
    const finalState = await compiled.invoke({
      criteria: graphInput.criteria,
      candidate: graphInput.candidate,
      resumeSnapshot: graphInput.resumeSnapshot,
      screeningAnswers: graphInput.screeningAnswers,
      jobTitle: graphInput.jobTitle,
      resumeRedaction: null,
      screeningRedactions: [],
      responses: [],
      alerts: [],
      recommendation: null,
      recommendationRationale: "",
      cost: EMPTY_COST,
    });

    if (finalState.recommendation === null) {
      throw new Error("Evaluation graph finished without a recommendation");
    }

    span.setAttributes({
      [COPILOT_ATTR.recommendation]: finalState.recommendation,
      [COPILOT_ATTR.totalTokens]: finalState.cost.totalTokens,
    });
    return {
      suggestedEvaluation: {
        recommendation: finalState.recommendation,
        recommendationRationale: finalState.recommendationRationale,
        responses: finalState.responses,
        alerts: finalState.alerts,
      },
      cost: finalState.cost,
    };
  }
}

/** Placeholder used before LLM/graph wiring is available. */
export function createEvaluationGraphPlaceholder(): {
  readonly ready: false;
} {
  return { ready: false };
}
