import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Shared by the batch runners (`experiment:bias`, `experiment:quality`): LLM
 * configuration from the environment and the pinned manifest that refuses to
 * mix configurations in one output folder (protocol, ticket 35).
 */

function optionalNumber(raw: string | undefined, fallback: number | null): number | null {
  const trimmed = raw?.trim() ?? "";
  return trimmed.length === 0 ? fallback : Number(trimmed);
}

/**
 * OPENAI_API_KEY, OPENAI_BASE_URL, OPENAI_MODEL, COPILOT_LLM_TEMPERATURE
 * (default 0 here), COPILOT_LLM_SEED, COPILOT_LLM_SEED_SUPPORTED (false → never
 * send seed), COPILOT_LLM_REASONING_EFFORT.
 */
export function experimentLlmConfigFromEnv(env: NodeJS.ProcessEnv) {
  const apiKey = env.OPENAI_API_KEY?.trim() ?? "";
  if (apiKey.length === 0) {
    throw new Error("OPENAI_API_KEY is required (use any value with Ollama)");
  }
  const config = {
    enabled: true,
    apiKey,
    baseUrl: env.OPENAI_BASE_URL?.trim() || null,
    model: env.OPENAI_MODEL?.trim() || "llama3.1:8b",
    temperature: optionalNumber(env.COPILOT_LLM_TEMPERATURE, 0),
    seed: optionalNumber(env.COPILOT_LLM_SEED, null),
    seedSupported: !["false", "0"].includes(env.COPILOT_LLM_SEED_SUPPORTED?.trim().toLowerCase() ?? ""),
    reasoningEffort: env.COPILOT_LLM_REASONING_EFFORT?.trim() || null,
  };
  if (!config.seedSupported && config.seed !== null) {
    throw new Error("COPILOT_LLM_SEED cannot be set when COPILOT_LLM_SEED_SUPPORTED=false");
  }
  return config;
}

/** Best effort: pin the exact local weights when the endpoint is Ollama. */
export async function ollamaDigest(baseUrl: string | null, model: string): Promise<string | null> {
  if (baseUrl === null) {
    return null;
  }
  try {
    const origin = new URL(baseUrl).origin;
    const response = await fetch(`${origin}/api/tags`, { signal: AbortSignal.timeout(5000) });
    const body = (await response.json()) as { models?: Array<{ name: string; digest: string }> };
    return body.models?.find((item) => item.name === model)?.digest ?? null;
  } catch {
    return null;
  }
}

/**
 * Writes `manifest.json` on the first run; on later runs, throws when any
 * pinned field differs, so one folder never mixes configurations.
 */
export function writeOrCheckManifest<T extends Record<string, unknown>>(
  outDir: string,
  manifest: T,
  pinned: readonly (keyof T & string)[],
  defaults: Partial<T> = {},
): void {
  const manifestPath = join(outDir, "manifest.json");
  if (!existsSync(manifestPath)) {
    writeFileSync(manifestPath, `${JSON.stringify({ ...manifest, createdAt: new Date().toISOString() }, null, 2)}\n`);
    return;
  }
  // Folders written before a field existed ran with its default.
  const previous = { ...defaults, ...JSON.parse(readFileSync(manifestPath, "utf8")) } as T;
  const changed = pinned.filter((field) => JSON.stringify(previous[field]) !== JSON.stringify(manifest[field]));
  if (changed.length > 0) {
    throw new Error(`${outDir} was produced with another configuration (${changed.join(", ")}); use a new --out`);
  }
}
