import { describe, expect, it } from "vitest";

import { MCP_OPERATIONS } from "../src/adapters/mcp/catalog.js";
import { buildMcpOpenApiDocument } from "../src/adapters/mcp/openapi.js";
import { mcpToolInputSchema } from "../src/adapters/mcp/tool-input-schema.js";

describe("MCP OpenAPI document", () => {
  const document = buildMcpOpenApiDocument() as {
    openapi?: string;
    paths?: Record<string, Record<string, unknown>>;
    components?: { schemas?: Record<string, unknown> };
    "x-mcp-tools"?: Array<{
      name: string;
      kind: string;
      inputSchema: { properties?: Record<string, unknown>; required?: string[] };
    }>;
  };

  it("is OpenAPI 3.1 Streamable HTTP on /mcp", () => {
    expect(document.openapi).toBe("3.1.0");
    expect(document.paths?.["/mcp"]?.post).toBeDefined();
    expect(document.paths?.["/mcp"]?.get).toBeDefined();
    expect(document.paths?.["/mcp"]?.delete).toBeDefined();
  });

  it("lists every execute/query tool with the same inputSchema as tools/list", () => {
    const listed = document["x-mcp-tools"] ?? [];
    const names = listed.map((tool) => tool.name).sort();
    expect(names).toEqual(
      [...MCP_OPERATIONS].map((operation) => operation.name).sort(),
    );
    for (const operation of MCP_OPERATIONS) {
      const advertised = listed.find((tool) => tool.name === operation.name);
      expect(advertised?.inputSchema).toEqual(mcpToolInputSchema(operation));
    }
  });

  it("omits command type from createJob and advertises idempotencyKey", () => {
    const createJob = document["x-mcp-tools"]?.find(
      (tool) => tool.name === "createJob",
    );
    expect(createJob?.kind).toBe("command");
    expect(createJob?.inputSchema.required).toEqual(["title"]);
    expect(createJob?.inputSchema.properties).toMatchObject({
      title: { type: "string" },
      idempotencyKey: { type: "string" },
    });
    expect(createJob?.inputSchema.properties).not.toHaveProperty("type");
  });
});
