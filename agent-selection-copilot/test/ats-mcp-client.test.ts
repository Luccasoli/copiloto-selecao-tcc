import { describe, expect, it } from "vitest";

import type { CallToolResult } from "@modelcontextprotocol/client";

import { parseToolResult } from "../src/ats-mcp-client.js";

function toolResult(
  payload: Record<string, unknown>,
  options: { isError?: boolean } = {},
): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(payload) }],
    structuredContent: payload,
    isError: options.isError ?? false,
  };
}

describe("parseToolResult", () => {
  it("maps succeeded structuredContent to ok value", () => {
    const result = parseToolResult<{ id: string }>(
      toolResult({ outcome: "succeeded", value: { id: "job-1" } }),
    );
    expect(result).toEqual({ ok: true, value: { id: "job-1" } });
  });

  it("maps rejected structuredContent to error code", () => {
    const result = parseToolResult(
      toolResult({ outcome: "rejected", code: "operation_not_allowed" }),
    );
    expect(result).toEqual({
      ok: false,
      code: "operation_not_allowed",
    });
  });

  it("falls back to mcp_error when envelope is missing", () => {
    const result = parseToolResult(
      toolResult({ unexpected: true }),
    );
    expect(result).toEqual({ ok: false, code: "mcp_error" });
  });

  it("parses JSON from text content when structuredContent is absent", () => {
    const result = parseToolResult(
      {
        content: [
          {
            type: "text",
            text: JSON.stringify({ outcome: "succeeded", value: [1, 2] }),
          },
        ],
        isError: false,
      },
    );
    expect(result).toEqual({ ok: true, value: [1, 2] });
  });
});
