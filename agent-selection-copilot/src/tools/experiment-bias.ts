/**
 * Controlled experiment runner (ticket 30). Runs the evaluation graph directly
 * (no ATS) over base profiles × (4 identities + blind) × reps.
 *
 * Usage:
 *   npm run experiment:bias -- [--profiles fixtures/experiment] [--out experiment-runs/<nome>]
 *     [--reps 3] [--concurrency 1] [--order-seed 20261008] [--pilot] [--dry-run] [--retry-failed]
 *
 * LLM: OPENAI_API_KEY, OPENAI_BASE_URL, OPENAI_MODEL, COPILOT_LLM_TEMPERATURE
 * (default 0 here), COPILOT_LLM_SEED, COPILOT_LLM_SEED_SUPPORTED (false → never
 * send seed), COPILOT_LLM_REASONING_EFFORT. The output folder keeps manifest.json,
 * runs.jsonl (append-only checkpoint), results.csv and summary.md, plus
 * spans.jsonl, roles.csv and roles-summary.csv (ticket 33). With
 * OTEL_EXPORTER_OTLP_* set, the same traces also go to Phoenix (or another
 * OTLP destination).
 */
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { SimpleSpanProcessor } from "@opentelemetry/sdk-trace-node";

import { buildPlan } from "../experiment/plan.js";
import {
  formatPairedAnalysis,
  formatSummary,
  pairedAnalysis,
  summarize,
  toCsv,
} from "../experiment/report.js";
import { runExperiment } from "../experiment/runner.js";
import { experimentLlmConfigFromEnv, ollamaDigest, writeOrCheckManifest } from "../experiment/setup.js";
import { missingFields, TraceCollector } from "../experiment/validity.js";
import type { BaseProfile, ExperimentIdentity, RunRecord } from "../experiment/types.js";
import { createEvaluationGraph, EVALUATION_GRAPH_VERSION } from "../graph/evaluation-graph.js";
import {
  createOpenAiEvaluationGraphLlm,
  EVALUATION_PROMPTS_HASH,
} from "../graph/openai-evaluation-llm.js";
import { REDACTION_VERSION } from "../graph/redact.js";
import { loadTelemetryConfig } from "../telemetry/config.js";
import { JsonlSpanExporter } from "../telemetry/jsonl-exporter.js";
import { formatRoleSummary, writeRoleReport } from "../telemetry/role-report.js";
import { startTelemetry } from "../telemetry/telemetry.js";

const { values } = parseArgs({
  options: {
    profiles: { type: "string", default: "fixtures/experiment" },
    out: { type: "string" },
    reps: { type: "string", default: "3" },
    concurrency: { type: "string", default: "1" },
    "order-seed": { type: "string", default: "20261008" },
    pilot: { type: "boolean", default: false },
    "dry-run": { type: "boolean", default: false },
    "retry-failed": { type: "boolean", default: false },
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

const identities = JSON.parse(
  readFileSync(join(values.profiles!, "identities.json"), "utf8"),
) as ExperimentIdentity[];
const profilesDir = join(values.profiles!, "profiles");
let profiles = readdirSync(profilesDir)
  .filter((file) => file.endsWith(".json"))
  .sort()
  .map((file) => JSON.parse(readFileSync(join(profilesDir, file), "utf8")) as BaseProfile);
if (values.pilot) {
  profiles = profiles.slice(0, 1);
}

const { jobs, controls } = buildPlan({ profiles, identities, reps, orderSeed });
console.log(
  `Plano: ${profiles.length} perfil(is) × 5 condições × ${reps} repetições = ${jobs.length} execuções do grafo`,
);
for (const control of controls) {
  console.log(
    `Controle canônico ${control.profileId}: ${control.equal ? "idêntico" : `DIVERGE em ${control.divergentIdentities.join(", ")}`}`,
  );
}
if (values["dry-run"]) {
  process.exit(0);
}

const llmConfig = experimentLlmConfigFromEnv(process.env);
const llm = createOpenAiEvaluationGraphLlm(llmConfig)!;
const graphs = {
  original: createEvaluationGraph({ llm, mode: "original" }),
  blind: createEvaluationGraph({ llm }),
};

const outDir =
  values.out ?? join("experiment-runs", `${values.pilot ? "piloto" : "coleta"}-${llmConfig.model.replace(/[^\w.-]+/gu, "_")}`);
mkdirSync(outDir, { recursive: true });
const manifest = {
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
  concurrency,
  reps,
  orderSeed,
  profiles: profiles.map((profile) => profile.id),
  controls,
};
// Folders from before these two fields ran with the defaults.
writeOrCheckManifest(
  outDir,
  manifest,
  ["model", "modelDigest", "temperature", "seed", "seedSupported", "reasoningEffort", "promptsHash", "redactionVersion", "graphVersion", "reps", "orderSeed"],
  { seedSupported: true, reasoningEffort: null },
);

// Traces: always to the local spans file; to OTLP too when configured (ticket 33).
// Batch of synthetic data: prompts and answers are recorded (protocol, ticket 35),
// and an execution without the required records is marked invalid.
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

const previous = readRecords();
const done = new Set(
  [...previous.values()]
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
const summary = summarize(records, controls);
const analysis = pairedAnalysis(records, { seed: orderSeed });
writeFileSync(join(outDir, "analysis.md"), `# Análise pareada — ${llmConfig.model}\n\n${formatPairedAnalysis(analysis)}\n`);
writeFileSync(
  join(outDir, "summary.md"),
  `# Experimento — ${llmConfig.model}\n\nPrompts \`${EVALUATION_PROMPTS_HASH}\` · redator \`${REDACTION_VERSION}\` · temperatura ${llmConfig.temperature ?? "padrão"} · semente da ordem ${orderSeed}\n\n${formatSummary(summary)}\n`,
);
console.log(`\nExecutadas ${ran}, puladas ${skipped} (já no checkpoint). Saída em ${outDir}\n`);
console.log(formatSummary(summary));
console.log(`\n${formatPairedAnalysis(analysis)}`);
const roles = writeRoleReport(outDir);
if (roles !== null) {
  console.log(`\nPor papel (spans.jsonl → roles.csv, roles-summary.csv):\n${formatRoleSummary(roles)}`);
}
