import { createAtsMcpClient, type AtsMcpClient } from "./ats-mcp-client.js";
import { createAtsSelectionReaders, type AtsSelectionReaders } from "./ats-readers.js";
import { SELECTION_MCP_TOOLS } from "./config.js";

const DEFAULT_BOOT_ATTEMPTS = 20;
const BOOT_RETRY_DELAY_MS = 250;

export type CreateAtsSelectionMcpInput = {
  mcpUrl: string;
  automationBearer: string;
  probeDelegatedRecruiterId: string;
  fetch?: typeof fetch;
  bootAttempts?: number;
  sleep?: (ms: number) => Promise<void>;
};

export type AtsSelectionMcp = {
  client: AtsMcpClient;
  readers: AtsSelectionReaders;
};

/**
 * Builds ATS MCP readers for selection. Automation Bearer stays in deps (service env).
 * Boot probe verifies tools/list is exactly the selection allowlist: a missing
 * tool breaks a flow, an extra one means the Actor got more power than the
 * copilot was reviewed with, so the service refuses to start.
 */
export async function createAtsSelectionMcp(
  input: CreateAtsSelectionMcpInput,
): Promise<AtsSelectionMcp> {
  const {
    probeDelegatedRecruiterId,
    bootAttempts = DEFAULT_BOOT_ATTEMPTS,
    sleep = sleepMs,
    mcpUrl,
    automationBearer,
    fetch,
  } = input;
  const client = createAtsMcpClient({ mcpUrl, automationBearer, fetch });
  const readers = createAtsSelectionReaders({ client });

  await retryBootProbe(
    async () => {
      const tools = await readers.listTools(probeDelegatedRecruiterId);
      const missing = SELECTION_MCP_TOOLS.filter((name) => !tools.includes(name));
      if (missing.length > 0) {
        throw new Error(
          `selection MCP boot probe missing tools: ${missing.join(", ")}`,
        );
      }
      const expected: readonly string[] = SELECTION_MCP_TOOLS;
      const extra = tools.filter((name) => !expected.includes(name));
      if (extra.length > 0) {
        throw new Error(
          `selection MCP boot probe found tools outside the allowlist: ${extra.join(", ")}`,
        );
      }
    },
    { attempts: bootAttempts, delayMs: BOOT_RETRY_DELAY_MS, sleep },
  );

  return { client, readers };
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function retryBootProbe(
  run: () => Promise<void>,
  options: {
    attempts: number;
    delayMs: number;
    sleep: (ms: number) => Promise<void>;
  },
): Promise<void> {
  const attempts = Math.max(1, options.attempts);
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await run();
      return;
    } catch (error) {
      lastError = error;
      if (attempt === attempts) {
        break;
      }
      await options.sleep(options.delayMs);
    }
  }
  throw lastError;
}
