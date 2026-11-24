import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";

import type { AtsApplication } from "../../application/ats-application.js";
import { isOperationAllowed } from "../../application/authorization.js";
import type { ApplicationContext } from "../../application/contracts/context.js";
import { MCP_OPERATIONS, type McpOperation } from "./catalog.js";
import { invokeMcpOperation } from "./invoke-operation.js";
import { mcpToolInputSchema } from "./tool-input-schema.js";

const sdkPassthroughInputSchema = z.object({}).catchall(z.unknown());

export function createAtsMcpServer(input: {
  application: AtsApplication;
  context: ApplicationContext;
}): McpServer {
  const server = new McpServer({
    name: "be-ats",
    version: "0.2.0",
  });

  for (const operation of MCP_OPERATIONS) {
    registerOperationTool(server, input, operation);
  }

  setAllowedToolsListHandler(server, input.context);

  return server;
}

function setAllowedToolsListHandler(
  server: McpServer,
  context: ApplicationContext,
): void {
  server.server.setRequestHandler("tools/list", () => ({
    tools: MCP_OPERATIONS.filter((operation) =>
      isOperationAllowed(context.actor, operation.name),
    ).map((operation) => ({
      name: operation.name,
      description: operation.name,
      inputSchema: mcpToolInputSchema(operation),
    })),
  }));
}

function registerOperationTool(
  server: McpServer,
  input: {
    application: AtsApplication;
    context: ApplicationContext;
  },
  operation: McpOperation,
): void {
  server.registerTool(
    operation.name,
    {
      description: operation.name,
      inputSchema: sdkPassthroughInputSchema,
    },
    async (args: Record<string, unknown>) =>
      invokeMcpOperation({
        application: input.application,
        context: input.context,
        operation,
        args,
      }),
  );
}
