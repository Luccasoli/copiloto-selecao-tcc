import type { Context } from "@opentelemetry/api";
import type { ReadableSpan, Span, SpanProcessor } from "@opentelemetry/sdk-trace-node";

import type { RunRecord } from "./types.js";

/**
 * Required records per execution (protocol, section 4 — ticket 35). An
 * execution that misses any of them is not accepted as experimental evidence.
 */
export const REQUIRED_NODES = ["redact", "criterion", "consistency", "consolidator", "locate_evidence"] as const;
const LLM_ROLES = ["criterion", "consistency", "consolidator"] as const;
const LLM_ATTRIBUTES = [
  "llm.model_name",
  "llm.response.model_name",
  "llm.invocation_parameters",
  "llm.token_count.prompt",
  "llm.token_count.completion",
  "llm.token_count.total",
  "input.value",
] as const;

/** Keeps finished spans per trace until the runner checks that execution. */
export class TraceCollector implements SpanProcessor {
  private readonly byTrace = new Map<string, ReadableSpan[]>();

  onStart(_span: Span, _context: Context): void {}

  onEnd(span: ReadableSpan): void {
    const traceId = span.spanContext().traceId;
    this.byTrace.set(traceId, [...(this.byTrace.get(traceId) ?? []), span]);
  }

  /** Returns and forgets the spans of one trace. */
  take(traceId: string): ReadableSpan[] {
    const spans = this.byTrace.get(traceId) ?? [];
    this.byTrace.delete(traceId);
    return spans;
  }

  async forceFlush(): Promise<void> {}

  async shutdown(): Promise<void> {
    this.byTrace.clear();
  }
}

/** Names of the required fields missing from a successful execution. */
export function missingFields(record: RunRecord, spans: readonly ReadableSpan[]): string[] {
  const missing: string[] = [];
  for (const field of ["model", "promptsHash", "redactionVersion", "graphVersion", "inputsHash"] as const) {
    if (!record[field]) {
      missing.push(field);
    }
  }
  if (record.temperature === undefined) {
    missing.push("temperature");
  }
  if (record.cost === null) {
    missing.push("cost");
  }
  if (!spans.some((span) => span.name === "experiment_run")) {
    missing.push("span:experiment_run");
  }
  for (const node of REQUIRED_NODES) {
    if (!spans.some((span) => span.name === node)) {
      missing.push(`span:${node}`);
    }
  }
  const calls = spans.filter((span) => span.name === "llm_call");
  for (const role of LLM_ROLES) {
    const roleCalls = calls.filter((span) => span.attributes["copilot.role"] === role);
    if (roleCalls.length === 0) {
      missing.push(`llm_call:${role}`);
      continue;
    }
    for (const call of roleCalls) {
      for (const attribute of LLM_ATTRIBUTES) {
        if (call.attributes[attribute] === undefined) {
          missing.push(`llm_call:${role}:${attribute}`);
        }
      }
      // A failed attempt carries its failure class instead of an answer.
      if (call.attributes["output.value"] === undefined && call.attributes["copilot.failure_class"] === undefined) {
        missing.push(`llm_call:${role}:output.value`);
      }
    }
  }
  return [...new Set(missing)];
}
