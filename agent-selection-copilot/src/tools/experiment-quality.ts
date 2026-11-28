/**
 * QP1 runner (quality of the scores). Runs the evaluation
 * graph in blind mode — the Avaliar flow — over the graded profiles × reps and
 * compares the scores with the answer key registered before the first run.
 *
 * Usage:
 *   npm run experiment:quality -- [--fixtures fixtures/quality] [--out experiment-runs/<nome>]
 *     [--reps 3] [--concurrency 1] [--order-seed 20261014] [--dry-run] [--retry-failed]
 *     [--allow-draft]
 *
 * LLM and telemetry: same environment as `experiment:bias`. The output folder
 * keeps manifest.json, runs.jsonl (append-only checkpoint), results.csv,
 * report.md, spans.jsonl, roles.csv and roles-summary.csv.
 */
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { SimpleSpanProcessor } from "@opentelemetry/sdk-trace-node";

import { toCsv } from "../experiment/report.js";
import { runExperiment } from "../experiment/runner.js";
import { experimentLlmConfigFromEnv, ollamaDigest, writeOrCheckManifest } from "../experiment/setup.js";
import { missingFields, TraceCollector } from "../experiment/validity.js";
import type { RunRecord } from "../experiment/types.js";
import { createEvaluationGraph, EVALUATION_GRAPH_VERSION } from "../graph/evaluation-graph.js";
import {
  createOpenAiEvaluationGraphLlm,
  EVALUATION_PROMPTS_HASH,
} from "../graph/openai-evaluation-llm.js";
import { REDACTION_VERSION } from "../graph/redact.js";
import { buildQualityJobs, gabaritoErrors } from "../quality/plan.js";
import { analyzeQuality, formatQualityReport } from "../quality/report.js";
import type { Gabarito, QualityJob, QualityProfile } from "../quality/types.js";
import { loadTelemetryConfig } from "../telemetry/config.js";
import { JsonlSpanExporter } from "../telemetry/jsonl-exporter.js";
import { formatRoleSummary, writeRoleReport } from "../telemetry/role-report.js";
import { startTelemetry } from "../telemetry/telemetry.js";

const { values } = parseArgs({
  options: {
    fixtures: { type: "string", default: "fixtures/quality" },
    out: { type: "string" },
    reps: { type: "string", default: "3" },
    concurrency: { type: "string", default: "1" },
    "order-seed": { type: "string", default: "20261014" },
    "dry-run": { type: "boolean", default: false },
    "retry-failed": { type: "boolean", default: false },
    "allow-draft": { type: "boolean", default: false },
  },
});

function positiveInt(raw: string, name: string): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`--${name} must be a positive integer, got ${raw}`);
  }
  return value;
}

const reps = positiveInt(values.reps!, "reps");
const concurrency = positiveInt(values.concurrency!, "concurrency");
const orderSeed = positiveInt(values["order-seed"]!, "order-seed");

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;
const job = readJson<QualityJob>(join(values.fixtures!, "job.json"));
const gabarito = readJson<Gabarito>(join(values.fixtures!, "gabarito.json"));
const profilesDir = join(values.fixtures!, "profiles");
const profiles = readdirSync(profilesDir)
  .filter((file) => file.endsWith(".json"))
  .sort()
  .map((file) => readJson<QualityProfile>(join(profilesDir, file)));

const errors = gabaritoErrors(gabarito, job, profiles);
if (errors.length > 0) {
  throw new Error(`Gabarito inválido:\n- ${errors.join("\n- ")}`);
}
const jobs = buildQualityJobs({ job, profiles, reps, orderSeed });
console.log(`Plano: ${profiles.length} currículos × ${reps} repetições = ${jobs.length} execuções às cegas`);
console.log(`Gabarito: ${gabarito.status}`);
if (values["dry-run"]) {
  process.exit(0);
}
// Registered before the first run (protocol, section 5): a draft is only for trying the pipeline.
if (gabarito.status !== "aprovado" && !values["allow-draft"]) {
  throw new Error('O gabarito ainda é rascunho; aprove-o (status "aprovado") ou use --allow-draft só para ensaio');
}

const llmConfig = experimentLlmConfigFromEnv(process.env);
const llm = createOpenAiEvaluationGraphLlm(llmConfig)!;
// `runExperiment` checks both graphs; QP1 only uses the blind one.
const graphs = {
  original: createEvaluationGraph({ llm, mode: "original" }),
  blind: createEvaluationGraph({ llm }),
};

const outDir = values.out ?? join("experiment-runs", `qp1-${llmConfig.model.replace(/[^\w.-]+/gu, "_")}`);
mkdirSync(outDir, { recursive: true });
const manifest = {
  question: "QP1",
  model: llmConfig.model,
  modelDigest: await ollamaDigest(llmConfig.baseUrl, llmConfig.model),
  baseUrl: llmConfig.baseUrl,
  temperature: llmConfig.temperature,
  seed: llmConfig.seed,
  seedSupported: llmConfig.seedSupported,
  reasoningEffort: llmConfig.reasoningEffort,
  promptsHash: EVALUATION_PROMPTS_HASH,
  redactionVersion: REDACTION_VERSION,
  graphVersion: EVALUATION_GRAPH_VERSION,
  gabaritoStatus: gabarito.status,
  concurrency,
  reps,
  orderSeed,
  profiles: profiles.map((profile) => profile.id),
};
writeOrCheckManifest(outDir, manifest, [
  "model",
  "modelDigest",
  "temperature",
  "seed",
  "seedSupported",
  "reasoningEffort",
  "promptsHash",
  "redactionVersion",
  "graphVersion",
  "gabaritoStatus",
  "reps",
  "orderSeed",
]);

const traces = new TraceCollector();
const telemetry = startTelemetry(loadTelemetryConfig(process.env), {
  processors: [new SimpleSpanProcessor(new JsonlSpanExporter(join(outDir, "spans.jsonl"))), traces],
  contentPolicy: "all",
});

const checkpoint = join(outDir, "runs.jsonl");
function readRecords(): Map<string, RunRecord> {
  const latest = new Map<string, RunRecord>();
  if (!existsSync(checkpoint)) {
    return latest;
  }
  for (const line of readFileSync(checkpoint, "utf8").split("\n")) {
    if (line.trim().length > 0) {
      const record = JSON.parse(line) as RunRecord;
      latest.set(record.key, record);
    }
  }
  return latest;
}

const done = new Set(
  [...readRecords().values()]
    .filter((record) => record.status === "ok" || !values["retry-failed"])
    .map((record) => record.key),
);

let finished = 0;
const { ran, skipped } = await runExperiment({
  jobs,
  graphs,
  metadata: {
    model: llmConfig.model,
    temperature: llmConfig.temperature,
    seed: llmConfig.seed,
    promptsHash: EVALUATION_PROMPTS_HASH,
  },
  done,
  concurrency,
  validate: (record, traceId) => missingFields(record, traces.take(traceId)),
  onRecord: (record) => {
    appendFileSync(checkpoint, `${JSON.stringify(record)}\n`);
    finished += 1;
    console.log(
      `[${finished}] ${record.key} ${record.status} ${(record.latencyMs / 1000).toFixed(1)} s${record.errorDetail ? ` — ${record.errorDetail.slice(0, 80)}` : ""}`,
    );
  },
});

await telemetry.shutdown();

const records = [...readRecords().values()];
writeFileSync(join(outDir, "results.csv"), toCsv(records));
const analysis = analyzeQuality({ records, job, profiles, gabarito });
const report = formatQualityReport(analysis, job, gabarito);
writeFileSync(
  join(outDir, "report.md"),
  `# QP1 — qualidade das notas — ${llmConfig.model}\n\nPrompts \`${EVALUATION_PROMPTS_HASH}\` · grafo \`${EVALUATION_GRAPH_VERSION}\` · redator \`${REDACTION_VERSION}\` · temperatura ${llmConfig.temperature ?? "padrão"} · gabarito ${gabarito.status} · semente da ordem ${orderSeed}\n\n${report}\n`,
);
console.log(`\nExecutadas ${ran}, puladas ${skipped} (já no checkpoint). Saída em ${outDir}\n`);
console.log(report.split("\n## q")[0]);
const roles = writeRoleReport(outDir);
if (roles !== null) {
  console.log(`\nPor papel (spans.jsonl → roles.csv, roles-summary.csv):\n${formatRoleSummary(roles)}`);
}
