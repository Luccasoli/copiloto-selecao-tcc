import { SEMRESATTRS_PROJECT_NAME } from "@arizeai/openinference-semantic-conventions";
import { ExportResultCode, type ExportResult } from "@opentelemetry/core";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  BatchSpanProcessor,
  NodeTracerProvider,
  type ReadableSpan,
  type SpanExporter,
  type SpanProcessor,
} from "@opentelemetry/sdk-trace-node";
import { ATTR_SERVICE_NAME } from "@opentelemetry/semantic-conventions";

import type { TelemetryConfig } from "./config.js";

export type Telemetry = {
  /** True when a tracer provider was registered (endpoint or extra processors). */
  readonly enabled: boolean;
  /** Never rejects: telemetry must not fail the caller. */
  forceFlush(): Promise<void>;
  /** Never rejects: telemetry must not fail the caller. */
  shutdown(): Promise<void>;
};

/**
 * What text may go into spans: nothing; only the redacted view, and only
 * when the active trace allows it (interactive flow); or everything (the
 * synthetic-data experiment batch, ticket 35).
 */
export type ContentPolicy = "off" | "redacted" | "all";

let contentPolicy: ContentPolicy = "off";

/** Read by the LLM spans together with the active trace's permission. */
export function currentContentPolicy(): ContentPolicy {
  return contentPolicy;
}

/** Logs the first failed export only, so a destination that is down stays quiet. */
class WarnOnceExporter implements SpanExporter {
  private warned = false;

  constructor(
    private readonly inner: SpanExporter,
    private readonly warn: (message: string) => void,
  ) {}

  export(spans: ReadableSpan[], resultCallback: (result: ExportResult) => void): void {
    try {
      this.inner.export(spans, (result) => {
        if (result.code !== ExportResultCode.SUCCESS) {
          this.warnOnce(result.error);
        }
        resultCallback(result);
      });
    } catch (error) {
      this.warnOnce(error);
      resultCallback({ code: ExportResultCode.FAILED, error: error as Error });
    }
  }

  shutdown(): Promise<void> {
    return this.inner.shutdown();
  }

  forceFlush(): Promise<void> {
    return this.inner.forceFlush?.() ?? Promise.resolve();
  }

  private warnOnce(error: unknown): void {
    if (this.warned) {
      return;
    }
    this.warned = true;
    const detail = error instanceof Error ? error.message : "unknown error";
    this.warn(`telemetry: trace export failed (${detail}); evaluations continue without traces`);
  }
}

const DISABLED: Telemetry = {
  enabled: false,
  forceFlush: async () => {},
  shutdown: async () => {},
};

async function quietly(action: () => Promise<void>): Promise<void> {
  try {
    await action();
  } catch {
    // Telemetry never fails the evaluation.
  }
}

/**
 * Registers the global tracer provider once per process. Without an endpoint
 * (and no extra processors) nothing is registered: the OTel API stays a no-op.
 */
export function startTelemetry(
  config: TelemetryConfig,
  options: {
    /** Replaces the OTLP exporter (tests). */
    exporter?: SpanExporter;
    /** Extra processors, e.g. the experiment's spans file. */
    processors?: SpanProcessor[];
    /** Overrides the config switch; the experiment batch uses "all". */
    contentPolicy?: ContentPolicy;
    warn?: (message: string) => void;
  } = {},
): Telemetry {
  contentPolicy = options.contentPolicy ?? (config.captureContent ? "redacted" : "off");
  const processors = [...(options.processors ?? [])];
  const exporter =
    options.exporter ??
    (config.tracesEndpoint !== null
      ? new OTLPTraceExporter({ url: config.tracesEndpoint, headers: config.headers })
      : null);
  if (exporter !== null) {
    processors.unshift(
      new BatchSpanProcessor(new WarnOnceExporter(exporter, options.warn ?? console.warn)),
    );
  }
  if (processors.length === 0) {
    return DISABLED;
  }

  const provider = new NodeTracerProvider({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: config.serviceName,
      [SEMRESATTRS_PROJECT_NAME]: config.serviceName,
    }),
    spanProcessors: processors,
  });
  provider.register();

  return {
    enabled: true,
    forceFlush: () => quietly(() => provider.forceFlush()),
    shutdown: () => quietly(() => provider.shutdown()),
  };
}
