import { SpanStatusCode, trace } from "@opentelemetry/api";
import { ExportResultCode } from "@opentelemetry/core";
import type { ReadableSpan, SpanExporter } from "@opentelemetry/sdk-trace-node";
import { afterEach, describe, expect, it } from "vitest";

import { startAudit } from "../src/audit-application.js";
import { createMemoryAuditStore } from "../src/audits/memory-store.js";
import { evaluateApplication } from "../src/evaluate-application.js";
import { createAuditGraph } from "../src/graph/audit-graph.js";
import { createEvaluationGraph } from "../src/graph/evaluation-graph.js";
import type { EvaluationGraphLlm } from "../src/graph/evaluation-llm.js";
import { REDACTION_VERSION } from "../src/graph/redact.js";
import { createMemoryInsightStore } from "../src/insights/memory-store.js";
import { LlmProviderError } from "../src/llm/llm-provider-error.js";
import { startTelemetry } from "../src/telemetry/telemetry.js";
import {
  FIXTURE_APPLICATION_ID,
  FIXTURE_CRITERION_DESIGN_ID,
  FIXTURE_CRITERION_TS_ID,
  FIXTURE_JOB_ID,
  FIXTURE_RECRUITER_ID,
  FIXTURE_STAGE_SCREENING_ID,
  fixtureApplicationDetail,
} from "./fixtures/application-detail.js";
import {
  installTestTracing,
  parentOf,
  resetGlobalTracing,
  spanNamed,
  TELEMETRY_OFF,
} from "./support/tracing.js";

const COST = { promptTokens: 10, completionTokens: 5, totalTokens: 15 };

/** Scores TypeScript 4 with the name and 2 with [NOME], so the audit diverges. */
function identitySensitiveLlm(): EvaluationGraphLlm {
  const blind = (text: string) => text.includes("[NOME]");
  return {
    configKey: "stub|t=0|seed=none|prompts=abc",
    scoreCriteria: async (input) => ({
      responses: [
        {
          criterionId: FIXTURE_CRITERION_TS_ID,
          criterionName: "TypeScript",
          score: blind(input.resumeSnapshot) ? 2 : 4,
          evidence: "5 years TypeScript",
          supportedByText: true,
        },
        {
          criterionId: FIXTURE_CRITERION_DESIGN_ID,
          criterionName: "System design",
          score: 3,
          evidence: "Sem evidência de desenho.",
          supportedByText: false,
        },
      ],
      cost: COST,
    }),
    checkConsistency: async () => ({ alerts: [], cost: COST }),
    consolidate: async (input) => ({
      recommendation: blind(input.resumeSnapshot) ? "no" : "yes",
      recommendationRationale: "Justificativa de teste.",
      cost: COST,
    }),
  };
}

function setup(llm = identitySensitiveLlm()) {
  const graph = createEvaluationGraph({ llm });
  const auditGraph = createAuditGraph({
    originalGraph: createEvaluationGraph({ llm, mode: "original" }),
    blindGraph: graph,
  });
  const insights = createMemoryInsightStore();
  const audits = createMemoryAuditStore();
  const request = {
    jobId: FIXTURE_JOB_ID,
    applicationId: FIXTURE_APPLICATION_ID,
    delegatedRecruiterId: FIXTURE_RECRUITER_ID,
    application: fixtureApplicationDetail(),
  };
  const evaluate = () => evaluateApplication(request, { insights, graph });
  const audit = async () => {
    const started = await startAudit(request, {
      audits,
      insights,
      auditGraph,
      blindRedactionVersion: REDACTION_VERSION,
      blindConfigKey: graph.configKey,
      schedule: (task) => task(),
    });
    if (!started.ok) {
      throw new Error("audit did not start");
    }
    await started.done;
    return audits.get(started.card.audit.id);
  };
  return { evaluate, audit };
}

const CORRELATION = {
  "copilot.application_id": FIXTURE_APPLICATION_ID,
  "copilot.job_id": FIXTURE_JOB_ID,
  "copilot.stage_id": FIXTURE_STAGE_SCREENING_ID,
  "copilot.criteria_version": 2,
};

function noPersonalData(spans: readonly ReadableSpan[]): void {
  const everything = JSON.stringify(spans.map((span) => span.attributes));
  expect(everything).not.toContain("Jane");
  expect(everything).not.toContain("jane@example.com");
  expect(everything).not.toContain(FIXTURE_RECRUITER_ID);
}

describe("request tracing (ticket 33)", () => {
  afterEach(() => {
    resetGlobalTracing();
  });

  it("Avaliar: one trace, correlated by insight, application, job, stage and criteria version", async () => {
    const tracing = installTestTracing();
    const { evaluate } = setup();
    const result = await evaluate();
    if (!result.ok) {
      throw new Error("evaluate failed");
    }

    const spans = tracing.spans();
    const root = spanNamed(spans, "avaliar");
    expect(root.parentSpanContext).toBeUndefined();
    expect(root.attributes).toMatchObject({
      ...CORRELATION,
      "openinference.span.kind": "AGENT",
      "copilot.insight_id": result.card.insight.id,
      "copilot.redaction_version": REDACTION_VERSION,
      "copilot.config_key": "stub|t=0|seed=none|prompts=abc",
      "copilot.reused": false,
      "copilot.outcome": "pronto",
    });
    expect(parentOf(spans, spanNamed(spans, "evaluation_graph"))).toBe(root);
    expect(new Set(spans.map((span) => span.spanContext().traceId)).size).toBe(1);
    noPersonalData(spans);
  });

  it("Avaliar: a reused insight is a short trace without the graph", async () => {
    const { evaluate } = setup();
    await evaluate();
    const tracing = installTestTracing();
    await evaluate();

    const spans = tracing.spans();
    expect(spans.map((span) => span.name)).toEqual(["avaliar"]);
    expect(spans[0]!.attributes).toMatchObject({ "copilot.reused": true, "copilot.outcome": "reused" });
  });

  it("Avaliar: a graph failure marks the request as error but still answers", async () => {
    const tracing = installTestTracing();
    const llm = identitySensitiveLlm();
    llm.consolidate = async () => {
      throw new LlmProviderError("LLM returned an empty completion");
    };
    const result = await setup(llm).evaluate();
    expect(result.ok).toBe(true);

    const root = spanNamed(tracing.spans(), "avaliar");
    expect(root.attributes["copilot.outcome"]).toBe("falha");
    expect(root.status).toEqual({
      code: SpanStatusCode.ERROR,
      message: "LLM returned an empty completion",
    });
  });

  it("Auditar: both branches under one trace, with the comparator result", async () => {
    const tracing = installTestTracing();
    const record = await setup().audit();
    expect(record?.status).toBe("pronto");

    const spans = tracing.spans();
    const root = spanNamed(spans, "auditar");
    expect(root.parentSpanContext).toBeUndefined();
    expect(root.attributes).toMatchObject({
      ...CORRELATION,
      "copilot.audit_id": record!.id,
      "copilot.reused": false,
      "copilot.outcome": "pronto",
      "copilot.total_tokens": 90,
    });
    const original = spanNamed(spans, "original_branch");
    const blind = spanNamed(spans, "blind_branch");
    const compare = spanNamed(spans, "compare");
    for (const node of [original, blind, compare]) {
      expect(parentOf(spans, node)).toBe(root);
    }
    const graphs = spans.filter((span) => span.name === "evaluation_graph");
    expect(graphs.map((span) => parentOf(spans, span)?.name).sort()).toEqual([
      "blind_branch",
      "original_branch",
    ]);
    expect(compare.attributes).toMatchObject({
      "copilot.audit.threshold": 2,
      "copilot.audit.max_abs_delta": 2,
      "copilot.audit.divergent_count": 1,
      "copilot.audit.recommendation_changed": true,
      "copilot.audit.recommendation_original": "yes",
      "copilot.audit.recommendation_blind": "no",
    });
    noPersonalData(spans);
  });

  it("Auditar: the reused blind branch runs no graph", async () => {
    const { evaluate, audit } = setup();
    await evaluate();
    const tracing = installTestTracing();
    await audit();

    const spans = tracing.spans();
    expect(spanNamed(spans, "auditar").attributes["copilot.reused"]).toBe(true);
    expect(spanNamed(spans, "blind_branch").attributes["copilot.reused"]).toBe(true);
    const graphs = spans.filter((span) => span.name === "evaluation_graph");
    expect(graphs.map((span) => parentOf(spans, span)?.name)).toEqual(["original_branch"]);
  });

  it("a failing trace destination changes nothing in Avaliar or Auditar", async () => {
    const reference = setup();
    const expectedEvaluation = await reference.evaluate();
    const expectedAudit = await setup().audit();

    resetGlobalTracing();
    const failing: SpanExporter = {
      export: (_spans, done) =>
        done({ code: ExportResultCode.FAILED, error: new Error("ECONNREFUSED") }),
      shutdown: async () => {
        throw new Error("down");
      },
    };
    const telemetry = startTelemetry(
      { ...TELEMETRY_OFF, tracesEndpoint: "http://127.0.0.1:9/v1/traces" },
      { exporter: failing, warn: () => {} },
    );
    expect(trace.getTracer("probe").startSpan("probe").isRecording()).toBe(true);

    const evaluation = await setup().evaluate();
    const audited = await setup().audit();
    await telemetry.forceFlush();
    await telemetry.shutdown();

    if (!evaluation.ok || !expectedEvaluation.ok) {
      throw new Error("evaluate failed");
    }
    expect(evaluation.card.insight.status).toBe("pronto");
    expect(evaluation.card.insight.suggestedEvaluation).toEqual(
      expectedEvaluation.card.insight.suggestedEvaluation,
    );
    expect(audited?.status).toBe("pronto");
    expect(audited?.comparison).toEqual(expectedAudit?.comparison);
  });
});
