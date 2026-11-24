import { trace } from "@opentelemetry/api";
import { ExportResultCode } from "@opentelemetry/core";
import type { ReadableSpan, SpanExporter } from "@opentelemetry/sdk-trace-node";
import { afterEach, describe, expect, it, vi } from "vitest";

import { loadSelectionRuntimeConfig } from "../src/config.js";
import { loadTelemetryConfig, parseOtlpHeaders } from "../src/telemetry/config.js";
import { currentContentPolicy, startTelemetry } from "../src/telemetry/telemetry.js";
import { resetGlobalTracing, TELEMETRY_OFF } from "./support/tracing.js";

describe("loadTelemetryConfig", () => {
  it("is off by default: no endpoint, no content", () => {
    expect(loadTelemetryConfig({})).toEqual({
      tracesEndpoint: null,
      headers: {},
      serviceName: "selection-copilot",
      captureContent: false,
    });
  });

  it("appends /v1/traces to the base OTLP endpoint", () => {
    expect(
      loadTelemetryConfig({ OTEL_EXPORTER_OTLP_ENDPOINT: "http://phoenix:6006/" }).tracesEndpoint,
    ).toBe("http://phoenix:6006/v1/traces");
  });

  it("uses the traces endpoint as is and prefers it over the base one", () => {
    expect(
      loadTelemetryConfig({
        OTEL_EXPORTER_OTLP_ENDPOINT: "http://ignored:4318",
        OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: "http://langfuse:3000/api/public/otel/v1/traces",
      }).tracesEndpoint,
    ).toBe("http://langfuse:3000/api/public/otel/v1/traces");
  });

  it("honours OTEL_SDK_DISABLED", () => {
    expect(
      loadTelemetryConfig({
        OTEL_EXPORTER_OTLP_ENDPOINT: "http://phoenix:6006",
        OTEL_SDK_DISABLED: "true",
      }).tracesEndpoint,
    ).toBeNull();
  });

  it("reads service name and the content switch", () => {
    const config = loadTelemetryConfig({ OTEL_SERVICE_NAME: "copiloto-demo", COPILOT_TRACE_CONTENT: "1" });
    expect(config.serviceName).toBe("copiloto-demo");
    expect(config.captureContent).toBe(true);
  });

  it("parses OTLP headers with URL-encoded values", () => {
    expect(parseOtlpHeaders("Authorization=Basic%20abc%3D,x-api-key=k1, broken ,=x")).toEqual({
      Authorization: "Basic abc=",
      "x-api-key": "k1",
    });
    expect(
      loadTelemetryConfig({
        OTEL_EXPORTER_OTLP_HEADERS: "a=1",
        OTEL_EXPORTER_OTLP_TRACES_HEADERS: "b=2",
      }).headers,
    ).toEqual({ b: "2" });
  });

  it("is part of the runtime config", () => {
    const config = loadSelectionRuntimeConfig({
      COPILOT_AUTOMATION_BEARER: "token",
      OTEL_EXPORTER_OTLP_ENDPOINT: "http://phoenix:6006",
    });
    expect(config.telemetry.tracesEndpoint).toBe("http://phoenix:6006/v1/traces");
  });
});

describe("startTelemetry", () => {
  afterEach(() => {
    resetGlobalTracing();
  });

  it("registers nothing without an endpoint: spans are no-ops", async () => {
    resetGlobalTracing();
    const telemetry = startTelemetry(TELEMETRY_OFF);
    expect(telemetry.enabled).toBe(false);
    const span = trace.getTracer("test").startSpan("noop");
    expect(span.isRecording()).toBe(false);
    span.end();
    await expect(telemetry.shutdown()).resolves.toBeUndefined();
    expect(currentContentPolicy()).toBe("off");
  });

  it("keeps working when the exporter fails, and warns only once", async () => {
    resetGlobalTracing();
    const failing: SpanExporter = {
      export: (_spans: ReadableSpan[], done) =>
        done({ code: ExportResultCode.FAILED, error: new Error("ECONNREFUSED") }),
      shutdown: async () => {},
    };
    const warn = vi.fn();
    const telemetry = startTelemetry(
      { ...TELEMETRY_OFF, tracesEndpoint: "http://127.0.0.1:9/v1/traces" },
      { exporter: failing, warn },
    );
    expect(telemetry.enabled).toBe(true);
    for (const name of ["a", "b"]) {
      trace.getTracer("test").startSpan(name).end();
      await telemetry.forceFlush();
    }
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain("ECONNREFUSED");
    await expect(telemetry.shutdown()).resolves.toBeUndefined();
  });

  it("survives an exporter that throws", async () => {
    resetGlobalTracing();
    const throwing: SpanExporter = {
      export: () => {
        throw new Error("boom");
      },
      shutdown: async () => {
        throw new Error("boom on shutdown");
      },
    };
    const telemetry = startTelemetry(TELEMETRY_OFF, { exporter: throwing, warn: () => {} });
    trace.getTracer("test").startSpan("a").end();
    await expect(telemetry.forceFlush()).resolves.toBeUndefined();
    await expect(telemetry.shutdown()).resolves.toBeUndefined();
  });
});
