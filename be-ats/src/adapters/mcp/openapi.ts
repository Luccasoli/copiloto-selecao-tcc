import { MCP_OPERATIONS, type McpOperation } from "./catalog.js";
import { mcpToolInputSchema, type JsonObjectSchema } from "./tool-input-schema.js";

const EXAMPLE_UUID = "00000000-0000-4000-8000-000000000001";
const EXAMPLE_TIME = "2026-08-16T15:00:00.000Z";

const PROBLEM_DETAILS = {
  type: "object",
  additionalProperties: false,
  required: [
    "type",
    "title",
    "status",
    "detail",
    "instance",
    "code",
    "correlationId",
  ],
  properties: {
    type: { type: "string", format: "uri" },
    title: { type: "string" },
    status: { type: "integer" },
    detail: { type: "string" },
    instance: { type: "string" },
    code: { type: "string" },
    correlationId: { type: "string", format: "uuid" },
    errors: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["field", "message"],
        properties: {
          field: { type: "string" },
          message: { type: "string" },
        },
      },
    },
  },
} as const;

/**
 * OpenAPI 3.1 for the ATS MCP Streamable HTTP port.
 *
 * The HTTP surface is one path (`/mcp`). Tools are JSON-RPC `tools/call` names
 * (1:1 with `execute` / `query` types), not extra REST routes.
 */
export function buildMcpOpenApiDocument(): Record<string, unknown> {
  const tools = MCP_OPERATIONS.map((operation) => describeTool(operation));
  const toolNames = tools.map((tool) => tool.name);
  const argumentSchemas: Record<string, JsonObjectSchema> = {};
  const callExamples: Record<string, { summary: string; value: unknown }> = {
    initialize: {
      summary: "initialize",
      value: jsonRpc(0, "initialize", {
        protocolVersion: "2025-11-25",
        capabilities: {},
        clientInfo: { name: "openapi-client", version: "0.2.0" },
      }),
    },
    ping: { summary: "ping", value: jsonRpc(1, "ping") },
    toolsList: { summary: "tools/list", value: jsonRpc(2, "tools/list") },
  };

  for (const tool of tools) {
    argumentSchemas[argumentSchemaName(tool.name)] = tool.inputSchema;
    callExamples[`call_${tool.name}`] = {
      summary: `tools/call ${tool.name}`,
      value: jsonRpc(3, "tools/call", {
        name: tool.name,
        arguments: exampleArguments(tool),
      }),
    };
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "BE ATS MCP",
      version: "0.2.0",
      description: [
        "Streamable HTTP MCP on the same Fastify process as REST (`POST|GET|DELETE /mcp`).",
        "Not a second host, not stdio, not a sidecar wrapping `/v1`.",
        "Auth matches REST: `Authorization: Bearer` (Actor) plus `Delegated-Recruiter-Id` on automation writes.",
        "`tools/list` is `isOperationAllowed` for that Actor — Recruiter sees the full catalog; the Job Creation Copilot automation sees its Job allowlist.",
        "Each tool name equals a command or query `type`. Mutations need `idempotencyKey` in arguments (not an HTTP `Idempotency-Key` header). Concurrency stays on `expectedVersion`.",
        "HTTP 401/403 identity failures use `application/problem+json`. Domain rejections (`operation_not_allowed`, `job_incomplete`, …) are JSON-RPC tool results with `isError: true` and `structuredContent.outcome: rejected`.",
      ].join("\n\n"),
    },
    servers: [{ url: "http://127.0.0.1:3000", description: "Local Compose backend" }],
    tags: [
      { name: "MCP transport", description: "JSON-RPC Streamable HTTP session" },
      { name: "MCP tools", description: "Catalog advertised by tools/list (filtered per Actor)" },
    ],
    security: [{ bearerAuth: [] }],
    "x-mcp-tools": tools,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description:
            "Actor token (Recruiter or automation). Unauthenticated POST /mcp returns 401 unauthenticated.",
        },
      },
      parameters: {
        DelegatedRecruiterId: {
          name: "Delegated-Recruiter-Id",
          in: "header",
          required: false,
          description:
            "Required for automation writes (copilot Actor). Missing delegate → tool rejection `invalid_delegation`. Recruiter tokens do not need it for their own work.",
          schema: { type: "string", format: "uuid" },
        },
        AcceptMcp: {
          name: "Accept",
          in: "header",
          required: true,
          schema: {
            type: "string",
            default: "application/json, text/event-stream",
          },
        },
        CorrelationId: {
          name: "Correlation-Id",
          in: "header",
          required: false,
          schema: { type: "string", format: "uuid" },
        },
        CausationId: {
          name: "Causation-Id",
          in: "header",
          required: false,
          schema: { type: "string", format: "uuid" },
        },
      },
      schemas: {
        ProblemDetails: PROBLEM_DETAILS,
        JsonRpcId: {
          oneOf: [{ type: "string" }, { type: "integer" }, { type: "null" }],
        },
        JsonRpcRequest: {
          type: "object",
          additionalProperties: true,
          required: ["jsonrpc", "method"],
          properties: {
            jsonrpc: { type: "string", const: "2.0" },
            id: { $ref: "#/components/schemas/JsonRpcId" },
            method: {
              type: "string",
              enum: [
                "initialize",
                "ping",
                "tools/list",
                "tools/call",
                "notifications/initialized",
              ],
            },
            params: { type: "object", additionalProperties: true },
          },
        },
        ToolsCallParams: {
          type: "object",
          additionalProperties: false,
          required: ["name", "arguments"],
          properties: {
            name: { type: "string", enum: toolNames },
            arguments: { type: "object", additionalProperties: true },
          },
        },
        McpToolResult: {
          type: "object",
          required: ["content", "structuredContent", "isError"],
          properties: {
            content: {
              type: "array",
              items: {
                type: "object",
                required: ["type", "text"],
                properties: {
                  type: { type: "string", const: "text" },
                  text: { type: "string" },
                },
              },
            },
            structuredContent: {
              oneOf: [
                { $ref: "#/components/schemas/McpToolSucceeded" },
                { $ref: "#/components/schemas/McpToolRejected" },
              ],
            },
            isError: { type: "boolean" },
          },
        },
        McpToolSucceeded: {
          type: "object",
          additionalProperties: true,
          required: ["outcome"],
          properties: {
            outcome: { type: "string", const: "succeeded" },
            operationId: { type: "string", format: "uuid" },
            value: true,
          },
        },
        McpToolRejected: {
          type: "object",
          additionalProperties: false,
          required: ["outcome", "code"],
          properties: {
            outcome: { type: "string", const: "rejected" },
            code: {
              type: "string",
              description:
                "Stable domain code from execute/query (e.g. operation_not_allowed, invalid_input, idempotency_key_required, invalid_delegation, job_incomplete, version_conflict).",
            },
          },
        },
        JsonRpcResultEnvelope: {
          type: "object",
          required: ["jsonrpc", "id"],
          properties: {
            jsonrpc: { type: "string", const: "2.0" },
            id: { $ref: "#/components/schemas/JsonRpcId" },
            result: { type: "object", additionalProperties: true },
            error: {
              type: "object",
              properties: {
                code: { type: "integer" },
                message: { type: "string" },
                data: true,
              },
            },
          },
        },
        ...argumentSchemas,
      },
    },
    paths: {
      "/mcp": {
        post: {
          tags: ["MCP transport"],
          operationId: "mcpJsonRpc",
          summary: "JSON-RPC over Streamable HTTP",
          description: [
            "Send `initialize`, `tools/list`, `tools/call`, or `ping`.",
            "Response may be `application/json` or `text/event-stream` (SSE `data:` line with the same JSON-RPC body).",
            "Pick a `tools/call_*` example for a specific command/query. `name` must match a tool from `tools/list` for that Bearer.",
          ].join("\n\n"),
          parameters: mcpHeaderParameters(),
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/JsonRpcRequest" },
                examples: callExamples,
              },
            },
          },
          responses: mcpResponses({
            "200": {
              description:
                "JSON-RPC success or protocol error. Domain tool rejections are HTTP 200 with `result.isError: true`.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/JsonRpcResultEnvelope" },
                  examples: {
                    toolsList: {
                      summary: "tools/list (subset)",
                      value: {
                        jsonrpc: "2.0",
                        id: 2,
                        result: {
                          tools: tools.slice(0, 3).map((tool) => ({
                            name: tool.name,
                            description: tool.name,
                            inputSchema: tool.inputSchema,
                          })),
                        },
                      },
                    },
                    toolsCallSucceeded: {
                      summary: "tools/call succeeded",
                      value: {
                        jsonrpc: "2.0",
                        id: 3,
                        result: {
                          isError: false,
                          content: [
                            {
                              type: "text",
                              text: JSON.stringify({
                                outcome: "succeeded",
                                operationId: EXAMPLE_UUID,
                                value: { jobId: EXAMPLE_UUID },
                              }),
                            },
                          ],
                          structuredContent: {
                            outcome: "succeeded",
                            operationId: EXAMPLE_UUID,
                            value: { jobId: EXAMPLE_UUID },
                          },
                        },
                      },
                    },
                    toolsCallRejected: {
                      summary: "tools/call domain rejection",
                      value: {
                        jsonrpc: "2.0",
                        id: 3,
                        result: {
                          isError: true,
                          content: [
                            {
                              type: "text",
                              text: JSON.stringify({
                                outcome: "rejected",
                                code: "operation_not_allowed",
                              }),
                            },
                          ],
                          structuredContent: {
                            outcome: "rejected",
                            code: "operation_not_allowed",
                          },
                        },
                      },
                    },
                  },
                },
                "text/event-stream": {
                  schema: { type: "string" },
                  example: `event: message\ndata: {"jsonrpc":"2.0","id":2,"result":{"tools":[]}}\n\n`,
                },
              },
            },
          }),
        },
        get: {
          tags: ["MCP transport"],
          operationId: "mcpSseListen",
          summary: "Optional SSE listener",
          description:
            "Streamable HTTP GET for server-initiated messages. Same Bearer as POST. This slice is request/response (`tools/list` / `tools/call`); GET is protocol surface, not a second catalog.",
          parameters: mcpHeaderParameters({ acceptOnly: true }),
          responses: mcpResponses({
            "200": {
              description: "SSE stream",
              content: {
                "text/event-stream": { schema: { type: "string" } },
              },
            },
          }),
        },
        delete: {
          tags: ["MCP transport"],
          operationId: "mcpEndSession",
          summary: "End MCP session",
          description:
            "Streamable HTTP session teardown. Same identity headers as POST. Stateless SDK usage may not require a session cookie; DELETE is still part of the transport.",
          parameters: mcpHeaderParameters({ acceptOnly: true }),
          responses: mcpResponses({
            "200": { description: "Session ended" },
            "204": { description: "Session ended" },
          }),
        },
      },
    },
  };
}

function describeTool(operation: McpOperation): {
  name: string;
  kind: McpOperationKindName;
  description: string;
  inputSchema: JsonObjectSchema;
} {
  const inputSchema = mcpToolInputSchema(operation);
  return {
    name: operation.name,
    kind: operation.kind,
    description:
      operation.kind === "command"
        ? `Mutating execute \`${operation.name}\`. Include \`idempotencyKey\`.`
        : `Query \`${operation.name}\`. No idempotency key.`,
    inputSchema,
  };
}

type McpOperationKindName = McpOperation["kind"];

function argumentSchemaName(toolName: string): string {
  return `${toolName.charAt(0).toUpperCase()}${toolName.slice(1)}Arguments`;
}

function jsonRpc(id: number, method: string, params?: unknown) {
  return params === undefined
    ? { jsonrpc: "2.0", id, method }
    : { jsonrpc: "2.0", id, method, params };
}

function mcpHeaderParameters(options: { acceptOnly?: boolean } = {}) {
  const accept = { $ref: "#/components/parameters/AcceptMcp" };
  if (options.acceptOnly) {
    return [
      accept,
      { $ref: "#/components/parameters/DelegatedRecruiterId" },
      { $ref: "#/components/parameters/CorrelationId" },
      { $ref: "#/components/parameters/CausationId" },
    ];
  }
  return [
    accept,
    { $ref: "#/components/parameters/DelegatedRecruiterId" },
    { $ref: "#/components/parameters/CorrelationId" },
    { $ref: "#/components/parameters/CausationId" },
  ];
}

function mcpResponses(extra: Record<string, unknown>) {
  return {
    ...extra,
    "400": {
      description: "Invalid identity headers (e.g. malformed Correlation-Id).",
      content: {
        "application/problem+json": {
          schema: { $ref: "#/components/schemas/ProblemDetails" },
        },
      },
    },
    "401": {
      description: "Missing/unknown Bearer — `unauthenticated`.",
      content: {
        "application/problem+json": {
          schema: { $ref: "#/components/schemas/ProblemDetails" },
          example: {
            type: "https://httpstatuses.com/401",
            title: "Unauthorized",
            status: 401,
            detail: "Authentication is required.",
            instance: "/mcp",
            code: "unauthenticated",
            correlationId: EXAMPLE_UUID,
          },
        },
      },
    },
    "403": {
      description: "Authenticated but identity context rejected (e.g. invalid delegation header shape).",
      content: {
        "application/problem+json": {
          schema: { $ref: "#/components/schemas/ProblemDetails" },
        },
      },
    },
  };
}

function exampleArguments(tool: {
  name: string;
  kind: McpOperationKindName;
  inputSchema: JsonObjectSchema;
}): Record<string, unknown> {
  const example = exampleObject(tool.inputSchema);
  if (tool.kind === "command") {
    example.idempotencyKey = `idempotency-${tool.name}-example`;
  }
  return example;
}

function exampleObject(schema: Record<string, unknown>): Record<string, unknown> {
  const properties = (schema.properties ?? {}) as Record<
    string,
    Record<string, unknown>
  >;
  const required = (schema.required as string[] | undefined) ?? [];
  const out: Record<string, unknown> = {};
  for (const field of required) {
    const fieldSchema = properties[field];
    if (fieldSchema !== undefined) {
      out[field] = exampleFromSchema(fieldSchema, field);
    }
  }
  return out;
}

function exampleFromSchema(
  schema: Record<string, unknown>,
  key: string,
): unknown {
  if (Array.isArray(schema.anyOf) && schema.anyOf[0] !== undefined) {
    return exampleFromSchema(schema.anyOf[0] as Record<string, unknown>, key);
  }
  if (Array.isArray(schema.oneOf) && schema.oneOf[0] !== undefined) {
    return exampleFromSchema(schema.oneOf[0] as Record<string, unknown>, key);
  }
  if (schema.const !== undefined) {
    return schema.const;
  }
  if (Array.isArray(schema.enum) && schema.enum[0] !== undefined) {
    return schema.enum[0];
  }
  if (schema.type === "array") {
    const items = (schema.items as Record<string, unknown> | undefined) ?? {
      type: "string",
    };
    return [exampleFromSchema(items, key)];
  }
  if (schema.type === "object" || schema.properties !== undefined) {
    return exampleObject(schema);
  }
  if (schema.type === "integer" || schema.type === "number") {
    return typeof schema.minimum === "number" ? schema.minimum : 1;
  }
  if (schema.type === "boolean") {
    return true;
  }
  if (schema.format === "uuid") {
    return EXAMPLE_UUID;
  }
  if (schema.format === "date-time") {
    return EXAMPLE_TIME;
  }
  if (key === "title") {
    return "Software Engineer";
  }
  if (key === "name") {
    return "Backend Engineer template";
  }
  return `${key}-example`;
}
