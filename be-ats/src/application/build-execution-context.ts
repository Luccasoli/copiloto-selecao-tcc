import { randomUUID } from "node:crypto";

import type { Actor } from "../domain/actors/actor.js";
import type { ApplicationContext } from "./contracts/context.js";
import { isUuid } from "./uuid.js";

export interface TransportIdentityHeaders {
  correlationId?: string;
  causationId?: string;
  delegatedRecruiterId?: string;
}

export type BuildExecutionContextResult =
  | { outcome: "authenticated"; context: ApplicationContext }
  | { outcome: "unauthenticated" }
  | {
      outcome: "rejected";
      code:
        | "invalid_correlation_id"
        | "invalid_causation_id"
        | "delegation_not_allowed"
        | "invalid_delegation";
    };

export async function buildExecutionContext(input: {
  authenticate: (token: string) => Promise<Actor | null>;
  findActorById: (id: string) => Promise<Actor | null>;
  auditOperationExists: (operationId: string) => Promise<boolean>;
  bearerToken: string | undefined;
  headers: TransportIdentityHeaders;
  createCorrelationId?: () => string;
}): Promise<BuildExecutionContextResult> {
  if (input.bearerToken === undefined || input.bearerToken.length === 0) {
    return { outcome: "unauthenticated" };
  }

  const actor = await input.authenticate(input.bearerToken);
  if (actor === null) {
    return { outcome: "unauthenticated" };
  }

  const correlationIdResult = resolveCorrelationId(
    input.headers.correlationId,
    input.createCorrelationId ?? randomUUID,
  );
  if (!correlationIdResult.ok) {
    return { outcome: "rejected", code: correlationIdResult.code };
  }

  let causationId: string | undefined;
  if (input.headers.causationId !== undefined) {
    if (!isUuid(input.headers.causationId)) {
      return { outcome: "rejected", code: "invalid_causation_id" };
    }
    const exists = await input.auditOperationExists(input.headers.causationId);
    if (!exists) {
      return { outcome: "rejected", code: "invalid_causation_id" };
    }
    causationId = input.headers.causationId;
  }

  let delegatedRecruiterId: string | undefined;
  if (input.headers.delegatedRecruiterId !== undefined) {
    if (actor.type !== "automation") {
      return { outcome: "rejected", code: "delegation_not_allowed" };
    }

    if (!isUuid(input.headers.delegatedRecruiterId)) {
      return { outcome: "rejected", code: "invalid_delegation" };
    }

    const delegated = await input.findActorById(
      input.headers.delegatedRecruiterId,
    );
    if (
      delegated === null ||
      delegated.type !== "recruiter" ||
      !delegated.active
    ) {
      return { outcome: "rejected", code: "invalid_delegation" };
    }

    delegatedRecruiterId = delegated.id;
  }

  const context: ApplicationContext = {
    actor,
    correlationId: correlationIdResult.correlationId,
    ...(causationId === undefined ? {} : { causationId }),
    ...(delegatedRecruiterId === undefined ? {} : { delegatedRecruiterId }),
  };

  return { outcome: "authenticated", context };
}

function resolveCorrelationId(
  value: string | undefined,
  createCorrelationId: () => string,
):
  | { ok: true; correlationId: string }
  | { ok: false; code: "invalid_correlation_id" } {
  if (value === undefined) {
    return { ok: true, correlationId: createCorrelationId() };
  }

  if (!isUuid(value)) {
    return { ok: false, code: "invalid_correlation_id" };
  }

  return { ok: true, correlationId: value };
}
