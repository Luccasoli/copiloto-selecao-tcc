import { context, trace } from "@opentelemetry/api";
import {
  InMemorySpanExporter,
  type ReadableSpan,
  SimpleSpanProcessor,
  type SpanExporter,
} from "@opentelemetry/sdk-trace-node";

import { DEFAULT_TELEMETRY_SERVICE_NAME, type TelemetryConfig } from "../../src/telemetry/config.js";
import { type ContentPolicy, startTelemetry, type Telemetry } from "../../src/telemetry/telemetry.js";

export const TELEMETRY_OFF: TelemetryConfig = {
  tracesEndpoint: null,
  headers: {},
  serviceName: DEFAULT_TELEMETRY_SERVICE_NAME,
  captureContent: false,
};

/** Drops any provider a previous test file registered (OTel globals are per process). */
export function resetGlobalTracing(): void {
  trace.disable();
  context.disable();
}

/** Registers a provider that keeps finished spans in memory. */
export function installTestTracing(
  options: { captureContent?: boolean; contentPolicy?: ContentPolicy; exporter?: SpanExporter } = {},
): { exporter: InMemorySpanExporter; telemetry: Telemetry; spans(): ReadableSpan[] } {
  resetGlobalTracing();
  const exporter = new InMemorySpanExporter();
  const telemetry = startTelemetry(
    { ...TELEMETRY_OFF, captureContent: options.captureContent ?? false },
    {
      processors: [new SimpleSpanProcessor(exporter)],
      ...(options.exporter !== undefined ? { exporter: options.exporter } : {}),
      ...(options.contentPolicy !== undefined ? { contentPolicy: options.contentPolicy } : {}),
      warn: () => {},
    },
  );
  return { exporter, telemetry, spans: () => exporter.getFinishedSpans() };
}

export function spanNamed(spans: readonly ReadableSpan[], name: string): ReadableSpan {
  const found = spans.find((span) => span.name === name);
  if (found === undefined) {
    throw new Error(`No span named ${name}; got ${spans.map((span) => span.name).join(", ")}`);
  }
  return found;
}

export function parentOf(spans: readonly ReadableSpan[], span: ReadableSpan): ReadableSpan | undefined {
  const parentId = span.parentSpanContext?.spanId;
  return spans.find((candidate) => candidate.spanContext().spanId === parentId);
}
