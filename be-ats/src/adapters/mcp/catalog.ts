import type { StableOperationName } from "../../application/authorization.js";
import {
  COMMAND_SCHEMAS,
  QUERY_SCHEMAS,
} from "../../application/contracts/operation-schemas.js";

export type McpOperationKind = "command" | "query";

export interface McpOperation {
  name: StableOperationName;
  kind: McpOperationKind;
}

export const MCP_OPERATIONS: readonly McpOperation[] = [
  ...(Object.keys(COMMAND_SCHEMAS) as Array<keyof typeof COMMAND_SCHEMAS>).map(
    (name) => ({ name, kind: "command" as const }),
  ),
  ...(Object.keys(QUERY_SCHEMAS) as Array<keyof typeof QUERY_SCHEMAS>).map(
    (name) => ({ name, kind: "query" as const }),
  ),
];
