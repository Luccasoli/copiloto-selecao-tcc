export type RecordedMcpCall = {
  url: string;
  method: string;
  headers: Record<string, string>;
  rpc: { method?: string; params?: unknown };
};

export type McpToolOutcome =
  | { outcome: "succeeded"; value?: unknown }
  | { outcome: "rejected"; code: string }
  | {
      outcome: "opaque";
      payload: Record<string, unknown>;
      isError?: boolean;
    };

function jsonRpcResult(id: unknown, result: unknown): Response {
  return new Response(JSON.stringify({ jsonrpc: "2.0", id, result }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

export function recordingMcpFetch(handler?: {
  toolNames?: string[];
  onToolsCall?: (params: {
    name: string;
    arguments?: Record<string, unknown>;
  }) => McpToolOutcome;
}) {
  const calls: RecordedMcpCall[] = [];
  const fetchImpl: typeof fetch = async (url, init) => {
    const bodyText =
      typeof init?.body === "string" ? init.body : init?.body?.toString();
    const rpc = bodyText
      ? (JSON.parse(bodyText) as {
          id?: unknown;
          method?: string;
          params?: unknown;
        })
      : {};
    calls.push({
      url: String(url),
      method: init?.method ?? "GET",
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      rpc,
    });

    if (init?.method === "GET") {
      return new Response("", { status: 405 });
    }
    if (rpc.method === "initialize") {
      const requested = (rpc.params as { protocolVersion?: string } | undefined)
        ?.protocolVersion;
      return jsonRpcResult(rpc.id, {
        protocolVersion: requested ?? "2025-11-25",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "be-ats", version: "0.2.0" },
      });
    }
    if (rpc.method === "notifications/initialized") {
      return new Response(null, { status: 202 });
    }
    if (rpc.method === "tools/list") {
      const names = handler?.toolNames ?? [];
      return jsonRpcResult(rpc.id, {
        tools: names.map((name) => ({
          name,
          inputSchema: { type: "object" },
        })),
      });
    }
    if (rpc.method === "tools/call") {
      const params = rpc.params as {
        name: string;
        arguments?: Record<string, unknown>;
      };
      const handled = handler?.onToolsCall?.(params) ?? {
        outcome: "succeeded" as const,
        value: { data: [], nextCursor: null },
      };
      if (handled.outcome === "rejected") {
        return jsonRpcResult(rpc.id, {
          content: [
            {
              type: "text",
              text: JSON.stringify({ outcome: "rejected", code: handled.code }),
            },
          ],
          structuredContent: { outcome: "rejected", code: handled.code },
          isError: true,
        });
      }
      if (handled.outcome === "opaque") {
        return jsonRpcResult(rpc.id, {
          content: [
            {
              type: "text",
              text: JSON.stringify(handled.payload),
            },
          ],
          structuredContent: handled.payload,
          isError: handled.isError ?? false,
        });
      }
      return jsonRpcResult(rpc.id, {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              outcome: "succeeded",
              value: handled.value,
            }),
          },
        ],
        structuredContent: { outcome: "succeeded", value: handled.value },
        isError: false,
      });
    }
    return new Response(JSON.stringify({ error: "unhandled" }), { status: 400 });
  };
  return { calls, fetchImpl };
}

export function toolsCall(calls: RecordedMcpCall[]) {
  return calls.find((call) => call.rpc.method === "tools/call");
}
