import {
  Client,
  StreamableHTTPClientTransport,
  type CallToolResult,
} from "@modelcontextprotocol/client";

export type AtsMcpClientDeps = {
  mcpUrl: string;
  automationBearer: string;
  fetch?: typeof fetch;
  createIdempotencyKey?: () => string;
};

export type AtsMcpCall = {
  name: string;
  arguments?: Record<string, unknown>;
  delegatedRecruiterId: string;
  /** Mutating execute tools require idempotencyKey (same duty as Idempotency-Key). */
  mutating?: boolean;
  /** Stable key for retries (e.g. confirm:{insightId}). Overrides auto-generated. */
  idempotencyKey?: string;
};

export type AtsMcpOk<T> = {
  ok: true;
  value: T;
};

export type AtsMcpErr = {
  ok: false;
  code: string;
};

export type AtsMcpResult<T> = AtsMcpOk<T> | AtsMcpErr;

export type AtsMcpClient = {
  listTools(options: { delegatedRecruiterId: string }): Promise<string[]>;
  callTool<T = unknown>(input: AtsMcpCall): Promise<AtsMcpResult<T>>;
};

let idempotencyCounter = 0;

export function createAtsMcpClient(deps: AtsMcpClientDeps): AtsMcpClient {
  const createIdempotencyKey =
    deps.createIdempotencyKey ??
    (() => `selection-copilot-${Date.now()}-${++idempotencyCounter}`);

  return {
    async listTools(options) {
      return withSession(deps, options.delegatedRecruiterId, async (client) => {
        const listed = await client.listTools();
        return listed.tools.map((tool) => tool.name);
      });
    },

    async callTool<T>(input: AtsMcpCall): Promise<AtsMcpResult<T>> {
      const args = { ...(input.arguments ?? {}) };
      if (input.mutating) {
        args.idempotencyKey =
          input.idempotencyKey ?? createIdempotencyKey();
      }
      return withSession(deps, input.delegatedRecruiterId, async (client) => {
        const result = await client.callTool({
          name: input.name,
          arguments: args,
        });
        return parseToolResult<T>(result);
      });
    },
  };
}

async function withSession<T>(
  deps: AtsMcpClientDeps,
  delegatedRecruiterId: string,
  run: (client: Client) => Promise<T>,
): Promise<T> {
  const transport = new StreamableHTTPClientTransport(new URL(deps.mcpUrl), {
    fetch: deps.fetch,
    requestInit: {
      headers: {
        Authorization: `Bearer ${deps.automationBearer}`,
        "Delegated-Recruiter-Id": delegatedRecruiterId,
      },
    },
  });
  const client = new Client({
    name: "selection-copilot",
    version: "0.0.1",
  });
  await client.connect(transport);
  try {
    return await run(client);
  } finally {
    await client.close();
  }
}

export function parseToolResult<T>(result: CallToolResult): AtsMcpResult<T> {
  const payload = structuredPayload(result);
  if (payload?.outcome === "rejected") {
    return {
      ok: false,
      code:
        typeof payload.code === "string" && payload.code.length > 0
          ? payload.code
          : "mcp_error",
    };
  }
  if (payload?.outcome === "succeeded") {
    return { ok: true, value: payload.value as T };
  }
  return { ok: false, code: "mcp_error" };
}

function structuredPayload(
  result: CallToolResult,
): Record<string, unknown> | undefined {
  if (
    result.structuredContent !== undefined &&
    typeof result.structuredContent === "object" &&
    result.structuredContent !== null
  ) {
    return result.structuredContent as Record<string, unknown>;
  }
  const text = result.content.find((part) => part.type === "text" && "text" in part);
  if (text === undefined || text.type !== "text") {
    return undefined;
  }
  try {
    const parsed = JSON.parse(text.text) as unknown;
    if (typeof parsed === "object" && parsed !== null) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return undefined;
  }
  return undefined;
}
