import { createHash } from "node:crypto";

import { Value } from "@sinclair/typebox/value";

import type {
  AtsApplication,
  ExecuteContext,
} from "../../application/ats-application.js";
import type { ApplicationContext } from "../../application/contracts/context.js";
import { isOperationAllowed } from "../../application/authorization.js";
import {
  COMMAND_SCHEMAS,
  QUERY_SCHEMAS,
  isCommandType,
  isQueryType,
} from "../../application/contracts/operation-schemas.js";
import type { McpOperation } from "./catalog.js";

export interface McpToolInvocationResult {
  content: Array<{ type: "text"; text: string }>;
  structuredContent: Record<string, unknown>;
  isError: boolean;
  [key: string]: unknown;
}

export async function invokeMcpOperation(input: {
  application: AtsApplication;
  context: ApplicationContext;
  operation: McpOperation;
  args: Record<string, unknown>;
}): Promise<McpToolInvocationResult> {
  if (!isOperationAllowed(input.context.actor, input.operation.name)) {
    return toolRejection("operation_not_allowed");
  }

  if (input.operation.kind === "query") {
    return invokeQuery(input);
  }

  return invokeCommand(input);
}

async function invokeCommand(input: {
  application: AtsApplication;
  context: ApplicationContext;
  operation: McpOperation;
  args: Record<string, unknown>;
}): Promise<McpToolInvocationResult> {
  if (
    input.context.actor.type === "automation" &&
    input.context.delegatedRecruiterId === undefined
  ) {
    return toolRejection("invalid_delegation");
  }

  if (!isCommandType(input.operation.name)) {
    return toolRejection("invalid_input");
  }

  const { idempotencyKey, ...fields } = input.args;
  const command = {
    ...fields,
    type: input.operation.name,
  };
  if (!Value.Check(COMMAND_SCHEMAS[input.operation.name], command)) {
    return toolRejection("invalid_input");
  }

  const context: ExecuteContext = { ...input.context };
  if (typeof idempotencyKey === "string" && idempotencyKey.length > 0) {
    context.idempotency = {
      key: idempotencyKey,
      fingerprint: fingerprintFor(command),
    };
  }

  const result = await input.application.execute(command, context);
  if (result.outcome === "rejected") {
    return toolRejection(result.code);
  }

  return toolSuccess({
    operationId: result.operationId,
    value: result.value,
  });
}

async function invokeQuery(input: {
  application: AtsApplication;
  context: ApplicationContext;
  operation: McpOperation;
  args: Record<string, unknown>;
}): Promise<McpToolInvocationResult> {
  if (!isQueryType(input.operation.name)) {
    return toolRejection("invalid_input");
  }

  const request = {
    ...input.args,
    type: input.operation.name,
  };
  if (!Value.Check(QUERY_SCHEMAS[input.operation.name], request)) {
    return toolRejection("invalid_input");
  }

  const result = await input.application.query(
    request,
    input.context,
  );
  if (result.outcome === "rejected") {
    return toolRejection(result.code);
  }

  return toolSuccess({ value: result.value });
}

function toolSuccess(payload: Record<string, unknown>): McpToolInvocationResult {
  const structuredContent = {
    outcome: "succeeded",
    ...payload,
  };
  return {
    content: [{ type: "text", text: JSON.stringify(structuredContent) }],
    structuredContent,
    isError: false,
  };
}

function toolRejection(code: string): McpToolInvocationResult {
  const structuredContent = {
    outcome: "rejected",
    code,
  };
  return {
    content: [{ type: "text", text: JSON.stringify(structuredContent) }],
    structuredContent,
    isError: true,
  };
}

function fingerprintFor(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}
