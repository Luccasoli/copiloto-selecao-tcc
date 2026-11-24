import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { csvCell } from "../experiment/report.js";
import type { SpanLine } from "./jsonl-exporter.js";

/**
 * Per-role breakdown of the experiment (ticket 33), computed from the local
 * spans file — never from the trace destination, so it does not depend on
 * Phoenix, Langfuse or LangSmith.
 */

export const GRAPH_NODES = ["redact", "criterion", "consistency", "consolidator", "locate_evidence"] as const;

export type RoleRow = {
  key: string | null;
  profileId: string | null;
  condition: string | null;
  mode: string | null;
  rep: number | null;
  traceId: string;
  node: string;
  status: "ok" | "error";
  latencyMs: number;
  attempts: number;
  failedAttempts: number;
  failureClasses: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

export type RoleSummaryRow = {
  mode: string | null;
  node: string;
  runs: number;
  errors: number;
  meanLatencyMs: number;
  maxLatencyMs: number;
  attempts: number;
  failedAttempts: number;
  totalTokens: number;
  meanTokens: number;
};

export function parseSpanLines(text: string): SpanLine[] {
  return text
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as SpanLine);
}

function numberAttr(span: SpanLine, key: string): number {
  const value = span.attributes[key];
  return typeof value === "number" ? value : 0;
}

function stringAttr(span: SpanLine | undefined, key: string): string | null {
  const value = span?.attributes[key];
  return typeof value === "string" ? value : null;
}

/** One row per graph node per run; LLM attempts are the node's `llm_call` children. */
export function roleRows(spans: readonly SpanLine[]): RoleRow[] {
  const byId = new Map(spans.map((span) => [span.spanId, span]));
  const children = new Map<string, SpanLine[]>();
  for (const span of spans) {
    if (span.parentSpanId !== null) {
      children.set(span.parentSpanId, [...(children.get(span.parentSpanId) ?? []), span]);
    }
  }
  const ancestor = (span: SpanLine, name: string): SpanLine | undefined => {
    let current = span.parentSpanId === null ? undefined : byId.get(span.parentSpanId);
    while (current !== undefined && current.name !== name) {
      current = current.parentSpanId === null ? undefined : byId.get(current.parentSpanId);
    }
    return current;
  };

  const rows: RoleRow[] = [];
  for (const span of spans) {
    if (!(GRAPH_NODES as readonly string[]).includes(span.name)) {
      continue;
    }
    const run = ancestor(span, "experiment_run");
    const graph = ancestor(span, "evaluation_graph");
    const calls = (children.get(span.spanId) ?? []).filter((child) => child.name === "llm_call");
    const failed = calls.filter((call) => stringAttr(call, "copilot.failure_class") !== null);
    const rep = run?.attributes["copilot.experiment.rep"];
    rows.push({
      key: stringAttr(run, "copilot.experiment.key"),
      profileId: stringAttr(run, "copilot.experiment.profile_id"),
      condition: stringAttr(run, "copilot.experiment.condition"),
      mode: stringAttr(graph, "copilot.mode"),
      rep: typeof rep === "number" ? rep : null,
      traceId: span.traceId,
      node: span.name,
      status: span.status,
      latencyMs: span.durationMs,
      attempts: calls.length,
      failedAttempts: failed.length,
      failureClasses: failed.map((call) => stringAttr(call, "copilot.failure_class")).join("|"),
      promptTokens: calls.reduce((sum, call) => sum + numberAttr(call, "llm.token_count.prompt"), 0),
      completionTokens: calls.reduce((sum, call) => sum + numberAttr(call, "llm.token_count.completion"), 0),
      totalTokens: calls.reduce((sum, call) => sum + numberAttr(call, "llm.token_count.total"), 0),
    });
  }
  return rows.sort(
    (left, right) =>
      (left.key ?? "").localeCompare(right.key ?? "") ||
      left.traceId.localeCompare(right.traceId) ||
      GRAPH_NODES.indexOf(left.node as never) - GRAPH_NODES.indexOf(right.node as never),
  );
}

/** Aggregates by mode × node, in graph order. */
export function roleSummary(rows: readonly RoleRow[]): RoleSummaryRow[] {
  const groups = new Map<string, RoleRow[]>();
  for (const row of rows) {
    const key = `${row.mode ?? ""}\u0000${row.node}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const round = (value: number) => Math.round(value * 10) / 10;
  return [...groups.values()]
    .map((group) => {
      const latencies = group.map((row) => row.latencyMs);
      const tokens = group.reduce((sum, row) => sum + row.totalTokens, 0);
      return {
        mode: group[0]!.mode,
        node: group[0]!.node,
        runs: group.length,
        errors: group.filter((row) => row.status === "error").length,
        meanLatencyMs: round(latencies.reduce((sum, value) => sum + value, 0) / group.length),
        maxLatencyMs: round(Math.max(...latencies)),
        attempts: group.reduce((sum, row) => sum + row.attempts, 0),
        failedAttempts: group.reduce((sum, row) => sum + row.failedAttempts, 0),
        totalTokens: tokens,
        meanTokens: round(tokens / group.length),
      };
    })
    .sort(
      (left, right) =>
        (left.mode ?? "").localeCompare(right.mode ?? "") ||
        GRAPH_NODES.indexOf(left.node as never) - GRAPH_NODES.indexOf(right.node as never),
    );
}

export function toObjectsCsv<T extends Record<string, unknown>>(rows: readonly T[], columns: readonly (keyof T & string)[]): string {
  const lines = [columns.join(",")];
  for (const row of rows) {
    lines.push(columns.map((column) => csvCell(row[column])).join(","));
  }
  return `${lines.join("\n")}\n`;
}

export const ROLE_COLUMNS = [
  "key",
  "profileId",
  "condition",
  "mode",
  "rep",
  "traceId",
  "node",
  "status",
  "latencyMs",
  "attempts",
  "failedAttempts",
  "failureClasses",
  "promptTokens",
  "completionTokens",
  "totalTokens",
] as const satisfies readonly (keyof RoleRow)[];

export const ROLE_SUMMARY_COLUMNS = [
  "mode",
  "node",
  "runs",
  "errors",
  "meanLatencyMs",
  "maxLatencyMs",
  "attempts",
  "failedAttempts",
  "totalTokens",
  "meanTokens",
] as const satisfies readonly (keyof RoleSummaryRow)[];

export function formatRoleSummary(summary: readonly RoleSummaryRow[]): string {
  const header = "| Modo | Nó | Execuções | Erros | Latência média (ms) | Latência máx. (ms) | Tentativas | Tentativas inválidas | Tokens | Tokens/execução |";
  const lines = [header, "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |"];
  for (const row of summary) {
    lines.push(
      `| ${row.mode ?? "—"} | ${row.node} | ${row.runs} | ${row.errors} | ${row.meanLatencyMs} | ${row.maxLatencyMs} | ${row.attempts} | ${row.failedAttempts} | ${row.totalTokens} | ${row.meanTokens} |`,
    );
  }
  return lines.join("\n");
}

/**
 * Reads `<dir>/spans.jsonl` and writes `roles.csv` (run × node) and
 * `roles-summary.csv` (mode × node). Returns null when there is no spans file.
 */
export function writeRoleReport(dir: string): RoleSummaryRow[] | null {
  const spansPath = join(dir, "spans.jsonl");
  if (!existsSync(spansPath)) {
    return null;
  }
  const rows = roleRows(parseSpanLines(readFileSync(spansPath, "utf8")));
  const summary = roleSummary(rows);
  writeFileSync(join(dir, "roles.csv"), toObjectsCsv(rows, ROLE_COLUMNS));
  writeFileSync(join(dir, "roles-summary.csv"), toObjectsCsv(summary, ROLE_SUMMARY_COLUMNS));
  return summary;
}
