import { randomUUID } from "node:crypto";

import { expect } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { buildHttpServer } from "../../src/adapters/http/server.js";
import { SEED_JOB_CREATION_COPILOT, SEED_SELECTION_COPILOT } from "../../src/demo/seed-constants.js";

export type McpInjectResponse = {
  body: string;
  headers: Record<string, unknown>;
  statusCode: number;
};

export function mcpHeaders(
  token: string,
  extra: Record<string, string> = {},
): Record<string, string> {
  return {
    authorization: `Bearer ${token}`,
    accept: "application/json, text/event-stream",
    "content-type": "application/json",
    ...extra,
  };
}

export function toolNames(response: McpInjectResponse): string[] {
  const payload = parseJsonRpc(response) as {
    result?: { tools?: Array<{ name: string }> };
  };
  const tools = payload.result?.tools;
  if (!Array.isArray(tools)) {
    throw new Error(`expected tools/list result, got ${response.body}`);
  }
  return tools.map((tool) => tool.name);
}

export function toolResult(response: McpInjectResponse): {
  content?: Array<{ type: string; text?: string }>;
  structuredContent?: unknown;
  isError?: boolean;
} {
  const payload = parseJsonRpc(response);
  if (payload.result === undefined || typeof payload.result !== "object") {
    throw new Error(`expected tools/call result, got ${response.body}`);
  }
  return payload.result as {
    content?: Array<{ type: string; text?: string }>;
    structuredContent?: unknown;
    isError?: boolean;
  };
}

export function jsonFromTool(result: {
  content?: Array<{ type: string; text?: string }>;
  structuredContent?: unknown;
}): Record<string, unknown> {
  if (
    result.structuredContent !== undefined &&
    typeof result.structuredContent === "object" &&
    result.structuredContent !== null
  ) {
    return result.structuredContent as Record<string, unknown>;
  }
  const text = result.content?.find((part) => part.type === "text")?.text;
  if (text === undefined) {
    throw new Error("expected structuredContent or text content on tool result");
  }
  return JSON.parse(text) as Record<string, unknown>;
}

export function succeededValue(response: McpInjectResponse): unknown {
  expect(response.statusCode).toBe(200);
  const result = toolResult(response);
  expect(result.isError).not.toBe(true);
  const payload = jsonFromTool(result);
  expect(payload.outcome).toBe("succeeded");
  return payload.value;
}

export function buildAuthenticatedServer(
  harness: ReturnType<typeof createMemoryAtsHarness>,
) {
  return buildHttpServer({
    readiness: { isReady: () => Promise.resolve(true) },
    application: harness.application,
    authenticate: (token) => harness.authenticate(token),
    findActorById: (id) => harness.findActorById(id),
    auditOperationExists: (operationId) =>
      harness.auditOperationExists(operationId),
  });
}

export async function provisionCopilot(
  harness: ReturnType<typeof createMemoryAtsHarness>,
) {
  const recruiterToken = `token-${randomUUID()}`;
  const recruiter = await harness.provisionActor({
    type: "recruiter",
    displayName: "Ada Recruiter",
    active: true,
    token: recruiterToken,
  });
  await harness.provisionActor({
    id: SEED_JOB_CREATION_COPILOT.id,
    type: "automation",
    displayName: SEED_JOB_CREATION_COPILOT.displayName,
    active: true,
    token: SEED_JOB_CREATION_COPILOT.token,
    allowedOperations: [...SEED_JOB_CREATION_COPILOT.allowedOperations],
  });
  return { recruiter, recruiterToken, server: buildAuthenticatedServer(harness) };
}

export async function provisionSelectionCopilot(
  harness: ReturnType<typeof createMemoryAtsHarness>,
) {
  const recruiterToken = `token-${randomUUID()}`;
  const recruiter = await harness.provisionActor({
    type: "recruiter",
    displayName: "Ada Recruiter",
    active: true,
    token: recruiterToken,
  });
  await harness.provisionActor({
    id: SEED_SELECTION_COPILOT.id,
    type: "automation",
    displayName: SEED_SELECTION_COPILOT.displayName,
    active: true,
    token: SEED_SELECTION_COPILOT.token,
    allowedOperations: [...SEED_SELECTION_COPILOT.allowedOperations],
  });
  return { recruiter, recruiterToken, server: buildAuthenticatedServer(harness) };
}

export async function callTool(
  server: ReturnType<typeof buildHttpServer>,
  input: {
    token: string;
    delegatedRecruiterId?: string;
    name: string;
    arguments: Record<string, unknown>;
    id?: number;
  },
) {
  return server.inject({
    method: "POST",
    url: "/mcp",
    headers: mcpHeaders(
      input.token,
      input.delegatedRecruiterId === undefined
        ? {}
        : { "delegated-recruiter-id": input.delegatedRecruiterId },
    ),
    payload: {
      jsonrpc: "2.0",
      id: input.id ?? 1,
      method: "tools/call",
      params: {
        name: input.name,
        arguments: input.arguments,
      },
    },
  });
}

function parseJsonRpc(response: {
  body: string;
  headers: Record<string, unknown>;
}): {
  result?: unknown;
  error?: unknown;
} {
  const contentType = response.headers["content-type"];
  if (typeof contentType === "string" && contentType.includes("text/event-stream")) {
    return parseSseJsonRpc(response.body);
  }
  return JSON.parse(response.body) as { result?: unknown; error?: unknown };
}

function parseSseJsonRpc(body: string): { result?: unknown; error?: unknown } {
  const dataLine = body.split("\n").find((line) => line.startsWith("data: "));
  if (dataLine === undefined) {
    throw new Error(`expected SSE data line, got ${body}`);
  }
  return JSON.parse(dataLine.slice("data: ".length)) as {
    result?: unknown;
    error?: unknown;
  };
}
