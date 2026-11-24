import type { ReadableSpan } from "@opentelemetry/sdk-trace-node";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { buildPlan } from "../src/experiment/plan.js";
import { runExperiment } from "../src/experiment/runner.js";
import type { BaseProfile, ExperimentIdentity, RunRecord } from "../src/experiment/types.js";
import { missingFields } from "../src/experiment/validity.js";
import { createEvaluationGraph } from "../src/graph/evaluation-graph.js";
import type { EvaluationGraphLlm } from "../src/graph/evaluation-llm.js";
import { completeJson, type JsonCompletionClient } from "../src/graph/openai-evaluation-llm.js";
import { installTestTracing, resetGlobalTracing } from "./support/tracing.js";

const fakeSpan = (name: string, attributes: Record<string, unknown> = {}): ReadableSpan =>
  ({ name, attributes, spanContext: () => ({ traceId: "t", spanId: name }) }) as unknown as ReadableSpan;

const LLM_ATTRS = {
  "llm.model_name": "m",
  "llm.response.model_name": "m",
  "llm.invocation_parameters": "{}",
  "llm.token_count.prompt": 1,
  "llm.token_count.completion": 1,
  "llm.token_count.total": 2,
  "input.value": "{}",
  "output.value": "{}",
};

const completeSpans = (): ReadableSpan[] => [
  fakeSpan("experiment_run"),
  ...["redact", "criterion", "consistency", "consolidator", "locate_evidence"].map((name) => fakeSpan(name)),
  ...["criterion", "consistency", "consolidator"].map((role) => fakeSpan("llm_call", { ...LLM_ATTRS, "copilot.role": role })),
];

const RECORD = {
  model: "m",
  temperature: 0,
  seed: null,
  promptsHash: "p",
  redactionVersion: "redact-ptbr-v4",
  graphVersion: "graph-v1",
  inputsHash: "h",
  cost: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
} as unknown as RunRecord;

describe("required records (protocol, ticket 35)", () => {
  afterEach(() => {
    resetGlobalTracing();
  });

  it("accepts an execution with every required record", () => {
    expect(missingFields(RECORD, completeSpans())).toEqual([]);
  });

  it("lists what is missing: a node, a role's content, the inputs hash", () => {
    const spans = completeSpans()
      .filter((span) => span.name !== "locate_evidence")
      .map((span) =>
        span.attributes["copilot.role"] === "consistency"
          ? fakeSpan("llm_call", { ...LLM_ATTRS, "copilot.role": "consistency", "input.value": undefined, "output.value": undefined })
          : span,
      );
    expect(missingFields({ ...RECORD, inputsHash: "" }, spans)).toEqual([
      "inputsHash",
      "span:locate_evidence",
      "llm_call:consistency:input.value",
      "llm_call:consistency:output.value",
    ]);
  });

  it("accepts a failed attempt that carries its failure class instead of an answer", () => {
    const spans = [
      ...completeSpans(),
      fakeSpan("llm_call", { ...LLM_ATTRS, "copilot.role": "criterion", "output.value": undefined, "copilot.failure_class": "schema" }),
    ];
    expect(missingFields(RECORD, spans)).toEqual([]);
  });

  it("marks an execution invalid when the check finds missing records", async () => {
    const identities: ExperimentIdentity[] = [
      { id: "f1", gender: "f", name: "Maria Silva", email: "maria@example.com" },
      { id: "f2", gender: "f", name: "Ana Oliveira", email: "ana@example.com" },
      { id: "m1", gender: "m", name: "José Santos", email: "jose@example.com" },
      { id: "m2", gender: "m", name: "João Souza", email: "joao@example.com" },
    ];
    const profile: BaseProfile = {
      id: "p1",
      jobTitle: "Backend",
      criteria: [{ id: "c1", name: "Backend", description: "" }],
      resume: "{{nome}} — {{Formado|Formada}} em Computação.",
      screening: [],
      identities: ["f1", "f2", "m1", "m2"],
    };
    const cost = { promptTokens: 1, completionTokens: 1, totalTokens: 2 };
    const llm: EvaluationGraphLlm = {
      scoreCriteria: async () => ({
        responses: [{ criterionId: "c1", criterionName: "Backend", score: 3, evidence: "Computação", supportedByText: true }],
        cost,
      }),
      checkConsistency: async () => ({ alerts: [], cost }),
      consolidate: async () => ({ recommendation: "yes", recommendationRationale: "Ok.", cost }),
    };
    const { jobs } = buildPlan({ profiles: [profile], identities, reps: 1, orderSeed: 1 });
    const records: RunRecord[] = [];
    await runExperiment({
      jobs: jobs.slice(0, 2),
      graphs: { original: createEvaluationGraph({ llm, mode: "original" }), blind: createEvaluationGraph({ llm }) },
      metadata: { model: "fake", temperature: 0, seed: null, promptsHash: "abc" },
      done: new Set(),
      concurrency: 1,
      validate: (_record, traceId) => (traceId.length > 0 ? ["span:llm_call"] : ["sem trace"]),
      onRecord: (record) => {
        records.push(record);
      },
    });
    expect(records.map((record) => record.status)).toEqual(["invalida", "invalida"]);
    expect(records[0]!.errorDetail).toBe("registro incompleto: span:llm_call");
  });

  it("records prompt and answer in every mode under the batch policy", async () => {
    const tracing = installTestTracing({ contentPolicy: "all" });
    const client = {
      chat: { completions: { create: async () => ({ choices: [{ message: { content: '{"ok": true}' } }], usage: {} }) } },
    } as unknown as JsonCompletionClient;
    await completeJson({ client, model: "m", systemPrompt: "s", userContent: "Maria Silva — formada", schema: z.object({ ok: z.boolean() }) });
    expect(tracing.spans()[0]!.attributes).toMatchObject({ "input.value": "Maria Silva — formada", "output.value": '{"ok": true}' });
  });
});
