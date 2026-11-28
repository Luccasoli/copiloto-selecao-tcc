import { SpanStatusCode } from "@opentelemetry/api";
import { afterEach, describe, expect, it } from "vitest";

import { createEvaluationGraph } from "../src/graph/evaluation-graph.js";
import type { EvaluationGraphLlm } from "../src/graph/evaluation-llm.js";
import { REDACTION_VERSION } from "../src/graph/redact.js";
import type { EvaluationGraphRunInput, StageCriterion } from "../src/graph/types.js";
import { LlmProviderError } from "../src/llm/llm-provider-error.js";
import { shouldCaptureContent } from "../src/telemetry/spans.js";
import { installTestTracing, parentOf, resetGlobalTracing, spanNamed } from "./support/tracing.js";

const CRITERIA: StageCriterion[] = [
  { id: "70000000-0000-4000-8000-000000000001", name: "TypeScript", description: "TS" },
];

const RUN_INPUT: EvaluationGraphRunInput = {
  criteria: CRITERIA,
  resumeSnapshot: "Ana Souza — formada em Computação, 5 anos de TypeScript. ana@example.com",
  screeningAnswers: [{ prompt: "Senioridade?", answer: "Sou engenheira pleno." }],
  jobTitle: "Backend",
  candidate: { name: "Ana Souza", email: "ana@example.com" },
};

function stubLlm(onCall: (role: string) => void = () => {}): EvaluationGraphLlm {
  return {
    configKey: "stub|t=0|seed=none|prompts=abc",
    scoreCriteria: async () => {
      onCall("criterion");
      return {
        responses: [
          {
            criterionId: CRITERIA[0]!.id,
            criterionName: "TypeScript",
            score: 4,
            evidence: "5 anos de TypeScript",
            supportedByText: true,
          },
        ],
        cost: { promptTokens: 80, completionTokens: 40, totalTokens: 120 },
      };
    },
    checkConsistency: async () => {
      onCall("consistency");
      return { alerts: [], cost: { promptTokens: 40, completionTokens: 20, totalTokens: 60 } };
    },
    consolidate: async () => {
      onCall("consolidator");
      return {
        recommendation: "yes",
        recommendationRationale: "Notas consistentes.",
        cost: { promptTokens: 30, completionTokens: 10, totalTokens: 40 },
      };
    },
  };
}

const NODES = ["redact", "criterion", "consistency", "consolidator", "locate_evidence"];

describe("evaluation graph tracing (ticket 33)", () => {
  afterEach(() => {
    resetGlobalTracing();
  });

  it("emits one root span with a child span per node", async () => {
    const tracing = installTestTracing();
    await createEvaluationGraph({ llm: stubLlm() }).run(RUN_INPUT);

    const spans = tracing.spans();
    const root = spanNamed(spans, "evaluation_graph");
    expect(root.parentSpanContext).toBeUndefined();
    expect(root.attributes).toMatchObject({
      "openinference.span.kind": "CHAIN",
      "copilot.mode": "blind",
      "copilot.redaction_version": REDACTION_VERSION,
      "copilot.config_key": "stub|t=0|seed=none|prompts=abc",
      "copilot.recommendation": "yes",
      "copilot.total_tokens": 220,
    });
    for (const name of NODES) {
      const node = spanNamed(spans, name);
      expect(parentOf(spans, node)).toBe(root);
      expect(node.spanContext().traceId).toBe(root.spanContext().traceId);
    }
    expect(spanNamed(spans, "criterion").attributes).toMatchObject({
      "copilot.role": "criterion",
      "copilot.scores": [4],
      "copilot.total_tokens": 120,
    });
    expect(spanNamed(spans, "consistency").attributes["copilot.alert_count"]).toBe(0);
    expect(spanNamed(spans, "locate_evidence").attributes["copilot.evidence_located"]).toBe(1);
  });

  it("records redaction counts, never the redacted text", async () => {
    const tracing = installTestTracing();
    await createEvaluationGraph({ llm: stubLlm() }).run(RUN_INPUT);

    const spans = tracing.spans();
    const redactAttrs = spanNamed(spans, "redact").attributes;
    expect(redactAttrs["copilot.redactions.name"]).toBeGreaterThanOrEqual(1);
    expect(redactAttrs["copilot.redactions.email"]).toBe(1);
    expect(redactAttrs["copilot.redactions.total"]).toBeGreaterThanOrEqual(3);

    const everything = JSON.stringify(spans.map((span) => span.attributes));
    expect(everything).not.toContain("Ana");
    expect(everything).not.toContain("Souza");
    expect(everything).not.toContain("ana@example.com");
  });

  it("marks the original branch and redacts nothing", async () => {
    const tracing = installTestTracing();
    await createEvaluationGraph({ llm: stubLlm(), mode: "original" }).run(RUN_INPUT);

    const spans = tracing.spans();
    const root = spanNamed(spans, "evaluation_graph");
    expect(root.attributes["copilot.mode"]).toBe("original");
    expect(root.attributes["copilot.redaction_version"]).toBeUndefined();
    expect(spanNamed(spans, "redact").attributes["copilot.redactions.total"]).toBe(0);
  });

  it("allows content only inside the blind graph, and only with the switch on", async () => {
    const seen: Record<string, boolean[]> = { blind: [], original: [], off: [] };
    installTestTracing({ captureContent: true });
    await createEvaluationGraph({ llm: stubLlm(() => seen.blind!.push(shouldCaptureContent())) }).run(RUN_INPUT);
    await createEvaluationGraph({
      llm: stubLlm(() => seen.original!.push(shouldCaptureContent())),
      mode: "original",
    }).run(RUN_INPUT);
    expect(shouldCaptureContent()).toBe(false);

    installTestTracing({ captureContent: false });
    await createEvaluationGraph({ llm: stubLlm(() => seen.off!.push(shouldCaptureContent())) }).run(RUN_INPUT);

    expect(seen.blind).toEqual([true, true, true]);
    expect(seen.original).toEqual([false, false, false]);
    expect(seen.off).toEqual([false, false, false]);
  });

  it("marks the failing node and the root as errors and rethrows", async () => {
    const tracing = installTestTracing();
    const llm = stubLlm();
    llm.checkConsistency = async () => {
      throw new LlmProviderError("LLM returned non-JSON content");
    };
    await expect(createEvaluationGraph({ llm }).run(RUN_INPUT)).rejects.toThrow("non-JSON");

    const spans = tracing.spans();
    expect(spanNamed(spans, "consistency").status).toEqual({
      code: SpanStatusCode.ERROR,
      message: "LLM returned non-JSON content",
    });
    expect(spanNamed(spans, "evaluation_graph").status.code).toBe(SpanStatusCode.ERROR);
    expect(spans.some((span) => span.name === "consolidator")).toBe(false);
  });

  it("runs the same without a registered provider", async () => {
    resetGlobalTracing();
    const result = await createEvaluationGraph({ llm: stubLlm() }).run(RUN_INPUT);
    expect(result.suggestedEvaluation.recommendation).toBe("yes");
  });
});
