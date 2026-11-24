import { Type, type TSchema } from "@sinclair/typebox";

import {
  COMMAND_SCHEMAS,
  QUERY_SCHEMAS,
  isCommandType,
  isQueryType,
} from "../../application/contracts/operation-schemas.js";
import type { McpOperation } from "./catalog.js";

export type JsonObjectSchema = {
  type: "object";
  [key: string]: unknown;
};

/** Same inputSchema advertised by `tools/list` (command `type` omitted; mutations get `idempotencyKey`). */
export function mcpToolInputSchema(operation: McpOperation): JsonObjectSchema {
  if (operation.kind === "command" && isCommandType(operation.name)) {
    return jsonObjectSchema(
      Type.Composite([
        Type.Omit(COMMAND_SCHEMAS[operation.name], ["type"]),
        Type.Object({
          idempotencyKey: Type.Optional(Type.String({ minLength: 1 })),
        }),
      ]),
    );
  }
  if (operation.kind === "query" && isQueryType(operation.name)) {
    return jsonObjectSchema(Type.Omit(QUERY_SCHEMAS[operation.name], ["type"]));
  }
  throw new Error(`MCP operation ${operation.name} has no command/query schema`);
}

function jsonObjectSchema(schema: TSchema): JsonObjectSchema {
  return {
    ...(JSON.parse(JSON.stringify(schema)) as Record<string, unknown>),
    type: "object",
  };
}
