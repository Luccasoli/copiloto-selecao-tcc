import { loadTelemetryConfig, type TelemetryConfig } from "./telemetry/config.js";

/**
 * Expected MCP tools for the selection automation Actor.
 * Must stay in sync with `be-ats/src/demo/seed-constants.ts` →
 * `SEED_SELECTION_COPILOT.allowedOperations`.
 */
export const SELECTION_MCP_READ_TOOLS = [
  "listApplications",
  "getApplication",
  "getJob",
] as const;

/** Write tool reserved for Confirm (not used in ticket 12). */
export const SELECTION_MCP_WRITE_TOOLS = ["submitEvaluation"] as const;

export const SELECTION_MCP_TOOLS = [
  ...SELECTION_MCP_READ_TOOLS,
  ...SELECTION_MCP_WRITE_TOOLS,
] as const;

/**
 * Canonical allowlist for cross-package contract tests.
 * Keep sorted arrays equal to SEED_SELECTION_COPILOT.allowedOperations in be-ats.
 */
export const SELECTION_COPILOT_ALLOWED_OPERATIONS = SELECTION_MCP_TOOLS;

export type SelectionLlmConfig = {
  /** NL path available: non-empty key and kill-switch not off. */
  enabled: boolean;
  apiKey: string | null;
  /** Omit → OpenAI SDK default base URL. */
  baseUrl: string | null;
  model: string;
  /** Fixed sampling for reproducible runs (ticket 30); null → provider default. */
  temperature: number | null;
  seed: number | null;
  /** false → never send `seed`, retries included (Gemini rejects the field). */
  seedSupported?: boolean;
  /** Sent as `reasoning_effort` when set (e.g. "none" turns Gemini thinking off). */
  reasoningEffort?: string | null;
};

export type SelectionRuntimeConfig = {
  host: string;
  port: number;
  /** Streamable HTTP MCP endpoint (explicit ATS_MCP_URL, else ATS_BASE_URL + /mcp). */
  atsMcpUrl: string;
  automationBearer: string;
  /** Recruiter UUID used for MCP boot probe and read smoke. */
  probeDelegatedRecruiterId: string;
  /**
   * Job id for MCP read smoke (default matches be-ats demo seed open role).
   * See `SEED_OPEN_JOB_ID` in be-ats/src/demo/seed-constants.ts.
   */
  probeJobId: string;
  /** When true, registers GET /v1/probe/mcp for dev smoke. */
  debugProbeEnabled: boolean;
  /** Cap for MCP listApplications in job-scoped chat (ticket 16). */
  jobApplicationListLimit: number;
  /**
   * Postgres URL for durable insights (ticket 17).
   * When unset, the runtime uses an in-memory store (tests / local without DB).
   */
  databaseUrl: string | null;
  llm: SelectionLlmConfig;
  /** Traces (ticket 33); off when no OTLP endpoint is set. */
  telemetry: TelemetryConfig;
};

/** Default chat model when NL is configured (ticket 13). */
export const DEFAULT_OPENAI_MODEL = "gpt-4o-2024-08-06";

/** Max applications loaded for job-scoped chat turns (ticket 16). */
export const DEFAULT_JOB_APPLICATION_LIST_LIMIT = 50;

/** Ada seed UUID — default probe identity (see be-ats seed-constants). */
export const DEFAULT_PROBE_RECRUITER_ID =
  "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

/** Default probe job — Senior Backend Engineer (Platform) from be-ats demo seed. */
export const DEFAULT_PROBE_JOB_ID = "10000000-0000-4000-8000-000000000006";

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function atsMcpUrlFrom(env: NodeJS.ProcessEnv): string {
  const explicit = env.ATS_MCP_URL?.trim();
  if (explicit) {
    return trimTrailingSlash(explicit);
  }
  const origin = trimTrailingSlash(
    env.ATS_BASE_URL?.trim() || "http://backend:3000",
  );
  return `${origin}/mcp`;
}

function isLlmKillSwitchOff(raw: string | undefined): boolean {
  if (raw === undefined) {
    return false;
  }
  const normalized = raw.trim().toLowerCase();
  return normalized === "false" || normalized === "0";
}

function optionalNumberFrom(raw: string | undefined, name: string): number | null {
  const trimmed = raw?.trim() ?? "";
  if (trimmed.length === 0) {
    return null;
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value)) {
    throw new Error(`${name} must be a number, got: ${trimmed}`);
  }
  return value;
}

function debugProbeEnabledFrom(env: NodeJS.ProcessEnv): boolean {
  const explicit = env.COPILOT_DEBUG_PROBE?.trim();
  if (explicit === "1") {
    return true;
  }
  if (explicit === "0") {
    return false;
  }
  return env.NODE_ENV !== "production";
}

export function loadSelectionRuntimeConfig(
  env: NodeJS.ProcessEnv = process.env,
): SelectionRuntimeConfig {
  const automationBearer = env.COPILOT_AUTOMATION_BEARER?.trim();
  if (!automationBearer) {
    throw new Error("COPILOT_AUTOMATION_BEARER is required");
  }

  const portRaw = env.PORT ?? "3002";
  const port = Number(portRaw);
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(`PORT must be a positive integer, got: ${portRaw}`);
  }

  const apiKeyRaw = env.OPENAI_API_KEY?.trim() ?? "";
  const apiKey = apiKeyRaw.length > 0 ? apiKeyRaw : null;
  const baseUrlRaw = env.OPENAI_BASE_URL?.trim() ?? "";
  const baseUrl = baseUrlRaw.length > 0 ? baseUrlRaw : null;
  const model = env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL;
  const enabled =
    apiKey !== null && !isLlmKillSwitchOff(env.COPILOT_LLM_ENABLED);
  const temperature = optionalNumberFrom(env.COPILOT_LLM_TEMPERATURE, "COPILOT_LLM_TEMPERATURE");
  const seed = optionalNumberFrom(env.COPILOT_LLM_SEED, "COPILOT_LLM_SEED");
  if (seed !== null && !Number.isInteger(seed)) {
    throw new Error(`COPILOT_LLM_SEED must be an integer, got: ${seed}`);
  }
  const seedSupported = !isLlmKillSwitchOff(env.COPILOT_LLM_SEED_SUPPORTED);
  if (!seedSupported && seed !== null) {
    throw new Error("COPILOT_LLM_SEED cannot be set when COPILOT_LLM_SEED_SUPPORTED=false");
  }
  const reasoningEffort = env.COPILOT_LLM_REASONING_EFFORT?.trim() || null;

  const jobListLimitRaw =
    env.COPILOT_JOB_LIST_LIMIT?.trim() ??
    String(DEFAULT_JOB_APPLICATION_LIST_LIMIT);
  const jobApplicationListLimit = Number(jobListLimitRaw);
  if (!Number.isInteger(jobApplicationListLimit) || jobApplicationListLimit <= 0) {
    throw new Error(
      `COPILOT_JOB_LIST_LIMIT must be a positive integer, got: ${jobListLimitRaw}`,
    );
  }

  return {
    host: env.HOST?.trim() || "0.0.0.0",
    port,
    atsMcpUrl: atsMcpUrlFrom(env),
    automationBearer,
    probeDelegatedRecruiterId:
      env.COPILOT_PROBE_RECRUITER_ID?.trim() || DEFAULT_PROBE_RECRUITER_ID,
    probeJobId: env.COPILOT_PROBE_JOB_ID?.trim() || DEFAULT_PROBE_JOB_ID,
    debugProbeEnabled: debugProbeEnabledFrom(env),
    jobApplicationListLimit,
    databaseUrl: env.DATABASE_URL?.trim() || null,
    llm: {
      enabled,
      apiKey,
      baseUrl,
      model,
      temperature,
      seed,
      seedSupported,
      reasoningEffort,
    },
    telemetry: loadTelemetryConfig(env),
  };
}
