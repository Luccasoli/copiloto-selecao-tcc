import {
  OpenInferenceSpanKind,
  SemanticConventions,
} from "@arizeai/openinference-semantic-conventions";
import {
  type AttributeValue,
  type Attributes,
  context,
  createContextKey,
  type Span,
  SpanStatusCode,
  trace,
} from "@opentelemetry/api";

import { currentContentPolicy } from "./telemetry.js";

export { OpenInferenceSpanKind as SpanKind };

export const TRACER_NAME = "selection-copilot";

/** Copilot-specific attributes (no OpenInference equivalent). Never personal data. */
export const COPILOT_ATTR = {
  applicationId: "copilot.application_id",
  jobId: "copilot.job_id",
  stageId: "copilot.stage_id",
  criteriaVersion: "copilot.criteria_version",
  insightId: "copilot.insight_id",
  auditId: "copilot.audit_id",
  mode: "copilot.mode",
  redactionVersion: "copilot.redaction_version",
  configKey: "copilot.config_key",
  role: "copilot.role",
  attempt: "copilot.attempt",
  failureClass: "copilot.failure_class",
  reused: "copilot.reused",
  outcome: "copilot.outcome",
  recommendation: "copilot.recommendation",
  scores: "copilot.scores",
  alertCount: "copilot.alert_count",
  totalTokens: "copilot.total_tokens",
  evidenceLocated: "copilot.evidence_located",
  graphVersion: "copilot.graph_version",
  inputsHash: "copilot.inputs_hash",
  /** Chat route chosen for an application-scoped turn, and who chose it. */
  intent: "copilot.intent",
  intentSource: "copilot.intent_source",
  /** Free question over one application or over the job queue. */
  chatScope: "copilot.chat_scope",
} as const;

/** Drops null/undefined so callers can pass optional values as they are. */
export function attributes(
  values: Record<string, AttributeValue | null | undefined>,
): Attributes {
  const result: Attributes = {};
  for (const [key, value] of Object.entries(values)) {
    if (value !== null && value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

/**
 * Runs `fn` inside an active span (children nest under it, also across
 * `await`), records a thrown error on the span and rethrows it unchanged.
 */
export function withSpan<T>(
  name: string,
  kind: OpenInferenceSpanKind,
  values: Record<string, AttributeValue | null | undefined>,
  fn: (span: Span) => Promise<T> | T,
): Promise<T> {
  return trace.getTracer(TRACER_NAME).startActiveSpan(
    name,
    { attributes: { ...attributes(values), [SemanticConventions.OPENINFERENCE_SPAN_KIND]: kind } },
    async (span) => {
      try {
        return await fn(span);
      } catch (error) {
        span.setStatus({
          code: SpanStatusCode.ERROR,
          message: error instanceof Error ? error.message : String(error),
        });
        if (error instanceof Error) {
          span.recordException(error);
        }
        throw error;
      } finally {
        span.end();
      }
    },
  );
}

const CONTENT_ALLOWED = createContextKey("copilot.trace_content_allowed");

/** Marks whether spans under `fn` may carry text: only the blind (redacted) view. */
export function withContentAllowed<T>(allowed: boolean, fn: () => T): T {
  return context.with(context.active().setValue(CONTENT_ALLOWED, allowed), fn);
}

/**
 * Interactive flow: only with the switch on and inside a trace that allows it
 * (blind view). Experiment batch ("all"): always — synthetic data only.
 */
export function shouldCaptureContent(): boolean {
  const policy = currentContentPolicy();
  return policy === "all" || (policy === "redacted" && context.active().getValue(CONTENT_ALLOWED) === true);
}
