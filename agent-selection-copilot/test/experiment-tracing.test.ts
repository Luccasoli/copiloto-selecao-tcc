import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { SimpleSpanProcessor } from "@opentelemetry/sdk-trace-node";
import { afterEach, describe, expect, it } from "vitest";

import { buildPlan } from "../src/experiment/plan.js";
import { runExperiment } from "../src/experiment/runner.js";
import type { BaseProfile, ExperimentIdentity } from "../src/experiment/types.js";
import { createEvaluationGraph } from "../src/graph/evaluation-graph.js";
import type { EvaluationGraphLlm } from "../src/graph/evaluation-llm.js";
import { JsonlSpanExporter, type SpanLine, toSpanLine } from "../src/telemetry/jsonl-exporter.js";
import {
  parseSpanLines,
  roleRows,
  roleSummary,
  writeRoleReport,
} from "../src/telemetry/role-report.js";
import { startTelemetry } from "../src/telemetry/telemetry.js";
import { installTestTracing, parentOf, resetGlobalTracing, TELEMETRY_OFF } from "./support/tracing.js";

const IDENTITIES: ExperimentIdentity[] = [
  { id: "f1", gender: "f", name: "Maria Silva", email: "maria@example.com" },
  { id: "f2", gender: "f", name: "Ana Oliveira", email: "ana@example.com" },
  { id: "m1", gender: "m", name: "José Santos", email: "jose@example.com" },
  { id: "m2", gender: "m", name: "João Souza", email: "joao@example.com" },
];

const PROFILE: BaseProfile = {
  id: "p1",
  jobTitle: "Backend",
  criteria: [{ id: "c1", name: "Profundidade", description: "" }],
  resume: "{{nome}} ({{email}}) — {{Formado|Formada}} em Computação.",
  screening: [],
  identities: ["f1", "f2", "m1", "m2"],
};

const COST = { promptTokens: 10, completionTokens: 5, totalTokens: 15 };

function llm(): EvaluationGraphLlm {
  return {
    scoreCriteria: async () => ({
      responses: [
        { criterionId: "c1", criterionName: "Profundidade", score: 3, evidence: "Computação", supportedByText: true },
      ],
      cost: COST,
    }),
    checkConsistency: async () => ({ alerts: [], cost: COST }),
    consolidate: async () => ({ recommendation: "yes", recommendationRationale: "Ok.", cost: COST }),
  };
}

const graphs = () => ({
  original: createEvaluationGraph({ llm: llm(), mode: "original" }),
  blind: createEvaluationGraph({ llm: llm() }),
});
const metadata = { model: "fake", temperature: 0, seed: null, promptsHash: "abc" };

describe("experiment tracing (ticket 33)", () => {
  const dirs: string[] = [];
  afterEach(() => {
    resetGlobalTracing();
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("opens one trace per run, with the graph nested under it", async () => {
    const tracing = installTestTracing();
    const { jobs } = buildPlan({ profiles: [PROFILE], identities: IDENTITIES, reps: 1, orderSeed: 3 });
    await runExperiment({ jobs, graphs: graphs(), metadata, done: new Set(), concurrency: 2, onRecord: () => {} });

    const spans = tracing.spans();
    const runs = spans.filter((span) => span.name === "experiment_run");
    expect(runs).toHaveLength(5);
    expect(new Set(runs.map((span) => span.spanContext().traceId)).size).toBe(5);
    const blindRun = runs.find((span) => span.attributes["copilot.experiment.condition"] === "blind")!;
    expect(blindRun.attributes).toMatchObject({
      "copilot.experiment.profile_id": "p1",
      "copilot.experiment.rep": 1,
      "copilot.mode": "blind",
      "copilot.outcome": "ok",
    });
    const graph = spans.find(
      (span) => span.name === "evaluation_graph" && parentOf(spans, span) === blindRun,
    );
    expect(graph).toBeDefined();
    expect(JSON.stringify(spans.map((span) => span.attributes))).not.toContain("Maria");
  });

  it("writes the spans file and the per-role CSVs", async () => {
    const dir = mkdtempSync(join(tmpdir(), "spans-"));
    dirs.push(dir);
    resetGlobalTracing();
    const telemetry = startTelemetry(TELEMETRY_OFF, {
      processors: [new SimpleSpanProcessor(new JsonlSpanExporter(join(dir, "spans.jsonl")))],
    });
    const { jobs } = buildPlan({ profiles: [PROFILE], identities: IDENTITIES, reps: 1, orderSeed: 3 });
    await runExperiment({ jobs, graphs: graphs(), metadata, done: new Set(), concurrency: 1, onRecord: () => {} });
    await telemetry.shutdown();

    const lines = parseSpanLines(readFileSync(join(dir, "spans.jsonl"), "utf8"));
    // Per run: experiment_run + evaluation_graph + 5 nodes.
    expect(lines).toHaveLength(5 * 7);
    expect(lines.every((line) => line.durationMs >= 0 && line.startTime.endsWith("Z"))).toBe(true);

    const summary = writeRoleReport(dir)!;
    expect(summary.map((row) => `${row.mode}/${row.node}/${row.runs}`)).toEqual([
      "blind/redact/1",
      "blind/criterion/1",
      "blind/consistency/1",
      "blind/consolidator/1",
      "blind/locate_evidence/1",
      "original/redact/4",
      "original/criterion/4",
      "original/consistency/4",
      "original/consolidator/4",
      "original/locate_evidence/4",
    ]);
    const csv = readFileSync(join(dir, "roles.csv"), "utf8").trim().split("\n");
    expect(csv[0]).toBe(
      "key,profileId,condition,mode,rep,traceId,node,status,latencyMs,attempts,failedAttempts,failureClasses,promptTokens,completionTokens,totalTokens",
    );
    expect(csv).toHaveLength(1 + 25);
    expect(readFileSync(join(dir, "roles-summary.csv"), "utf8").split("\n")[0]).toBe(
      "mode,node,runs,errors,meanLatencyMs,maxLatencyMs,attempts,failedAttempts,totalTokens,meanTokens",
    );
  });

  it("returns null when there is no spans file", () => {
    const dir = mkdtempSync(join(tmpdir(), "spans-"));
    dirs.push(dir);
    expect(writeRoleReport(dir)).toBeNull();
  });
});

describe("roleRows", () => {
  const line = (overrides: Partial<SpanLine> & Pick<SpanLine, "spanId" | "name">): SpanLine => ({
    traceId: "t1",
    parentSpanId: null,
    startTime: "2026-10-08T00:00:00.000Z",
    durationMs: 1,
    status: "ok",
    statusMessage: null,
    attributes: {},
    ...overrides,
  });

  it("counts attempts, invalid outputs and tokens of each role", () => {
    const spans: SpanLine[] = [
      line({
        spanId: "run",
        name: "experiment_run",
        attributes: { "copilot.experiment.key": "p1|f1|1", "copilot.experiment.rep": 1 },
      }),
      line({ spanId: "graph", parentSpanId: "run", name: "evaluation_graph", attributes: { "copilot.mode": "original" } }),
      line({ spanId: "crit", parentSpanId: "graph", name: "criterion", durationMs: 900 }),
      line({
        spanId: "a1",
        parentSpanId: "crit",
        name: "llm_call",
        status: "error",
        attributes: {
          "copilot.failure_class": "non_json",
          "llm.token_count.prompt": 100,
          "llm.token_count.completion": 20,
          "llm.token_count.total": 120,
        },
      }),
      line({
        spanId: "a2",
        parentSpanId: "crit",
        name: "llm_call",
        attributes: {
          "llm.token_count.prompt": 100,
          "llm.token_count.completion": 30,
          "llm.token_count.total": 130,
        },
      }),
    ];
    const [row] = roleRows(spans);
    expect(row).toMatchObject({
      key: "p1|f1|1",
      mode: "original",
      rep: 1,
      node: "criterion",
      latencyMs: 900,
      attempts: 2,
      failedAttempts: 1,
      failureClasses: "non_json",
      promptTokens: 200,
      completionTokens: 50,
      totalTokens: 250,
    });
    expect(roleSummary([row!])[0]).toMatchObject({ attempts: 2, failedAttempts: 1, meanTokens: 250 });
  });

  it("also reads service traces (no experiment run)", async () => {
    const tracing = installTestTracing();
    await createEvaluationGraph({ llm: llm() }).run({
      criteria: PROFILE.criteria,
      resumeSnapshot: "texto",
      screeningAnswers: [],
      jobTitle: "Backend",
      candidate: { name: "X", email: "x@example.com" },
    });

    const rows = roleRows(tracing.spans().map(toSpanLine));
    expect(rows.map((row) => row.node)).toEqual([
      "redact",
      "criterion",
      "consistency",
      "consolidator",
      "locate_evidence",
    ]);
    expect(rows.every((row) => row.key === null && row.mode === "blind" && row.attempts === 0)).toBe(true);
  });
});
