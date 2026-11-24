/**
 * Trace destination from the standard OTLP env vars (ticket 33), so Phoenix,
 * Langfuse or LangSmith is a configuration choice. No endpoint → nothing is
 * exported and the evaluation runs exactly the same.
 */
export type TelemetryConfig = {
  /** OTLP/HTTP traces URL; null → telemetry off. */
  tracesEndpoint: string | null;
  /** Auth headers for the destination (e.g. Langfuse Basic, LangSmith x-api-key). */
  headers: Record<string, string>;
  /** `service.name`; also the Phoenix project (`openinference.project.name`). */
  serviceName: string;
  /** Sends the redacted prompt/completion text; the `original` branch never does. */
  captureContent: boolean;
};

export const DEFAULT_TELEMETRY_SERVICE_NAME = "selection-copilot";

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function isOn(raw: string | undefined): boolean {
  const normalized = raw?.trim().toLowerCase() ?? "";
  return normalized === "true" || normalized === "1";
}

/** `k=v,k2=v2` with URL-encoded values, as in the OTel spec. */
export function parseOtlpHeaders(raw: string | undefined): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const pair of (raw ?? "").split(",")) {
    const separator = pair.indexOf("=");
    if (separator <= 0) {
      continue;
    }
    const key = pair.slice(0, separator).trim();
    const value = decodeURIComponent(pair.slice(separator + 1).trim());
    if (key.length > 0) {
      headers[key] = value;
    }
  }
  return headers;
}

function tracesEndpointFrom(env: NodeJS.ProcessEnv): string | null {
  if (isOn(env.OTEL_SDK_DISABLED)) {
    return null;
  }
  const traces = env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT?.trim();
  if (traces) {
    return traces;
  }
  const base = env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim();
  return base ? `${trimTrailingSlash(base)}/v1/traces` : null;
}

export function loadTelemetryConfig(env: NodeJS.ProcessEnv = process.env): TelemetryConfig {
  return {
    tracesEndpoint: tracesEndpointFrom(env),
    headers: parseOtlpHeaders(
      env.OTEL_EXPORTER_OTLP_TRACES_HEADERS ?? env.OTEL_EXPORTER_OTLP_HEADERS,
    ),
    serviceName: env.OTEL_SERVICE_NAME?.trim() || DEFAULT_TELEMETRY_SERVICE_NAME,
    captureContent: isOn(env.COPILOT_TRACE_CONTENT),
  };
}
