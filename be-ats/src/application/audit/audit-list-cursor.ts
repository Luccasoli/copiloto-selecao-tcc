import { createHash } from "node:crypto";

export const AUDIT_LIST_CURSOR_VERSION = 1;
export const AUDIT_LIST_DEFAULT_LIMIT = 20;
export const AUDIT_LIST_MAX_LIMIT = 100;

export interface AuditListFilters {
  occurredFrom?: Date;
  occurredTo?: Date;
  actorId?: string;
  actorType?: "recruiter" | "automation";
  operationName?: string;
  resourceType?: string;
  resourceId?: string;
  result?: "succeeded" | "rejected";
  correlationId?: string;
}

export interface AuditListCursorPayload {
  v: typeof AUDIT_LIST_CURSOR_VERSION;
  occurredAt: string;
  operationId: string;
  q: string;
}

export function hashAuditListQuery(filters: AuditListFilters): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        occurredFrom: filters.occurredFrom?.toISOString() ?? null,
        occurredTo: filters.occurredTo?.toISOString() ?? null,
        actorId: filters.actorId ?? null,
        actorType: filters.actorType ?? null,
        operationName: filters.operationName ?? null,
        resourceType: filters.resourceType ?? null,
        resourceId: filters.resourceId ?? null,
        result: filters.result ?? null,
        correlationId: filters.correlationId ?? null,
        order: ["occurredAt:desc", "operationId:desc"],
      }),
    )
    .digest("hex");
}

export function encodeAuditListCursor(input: {
  occurredAt: Date;
  operationId: string;
  filters: AuditListFilters;
}): string {
  const payload: AuditListCursorPayload = {
    v: AUDIT_LIST_CURSOR_VERSION,
    occurredAt: input.occurredAt.toISOString(),
    operationId: input.operationId,
    q: hashAuditListQuery(input.filters),
  };
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export type DecodeAuditListCursorResult =
  | {
      ok: true;
      occurredAt: Date;
      operationId: string;
    }
  | { ok: false; code: "invalid_cursor" };

export function decodeAuditListCursor(
  cursor: string,
  filters: AuditListFilters,
): DecodeAuditListCursorResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    return { ok: false, code: "invalid_cursor" };
  }

  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("v" in parsed) ||
    !("occurredAt" in parsed) ||
    !("operationId" in parsed) ||
    !("q" in parsed)
  ) {
    return { ok: false, code: "invalid_cursor" };
  }

  const payload = parsed as {
    v?: unknown;
    occurredAt?: unknown;
    operationId?: unknown;
    q?: unknown;
  };
  if (
    payload.v !== AUDIT_LIST_CURSOR_VERSION ||
    typeof payload.occurredAt !== "string" ||
    typeof payload.operationId !== "string" ||
    typeof payload.q !== "string"
  ) {
    return { ok: false, code: "invalid_cursor" };
  }

  const occurredAt = new Date(payload.occurredAt);
  if (Number.isNaN(occurredAt.getTime())) {
    return { ok: false, code: "invalid_cursor" };
  }

  if (payload.q !== hashAuditListQuery(filters)) {
    return { ok: false, code: "invalid_cursor" };
  }

  return {
    ok: true,
    occurredAt,
    operationId: payload.operationId,
  };
}

export function resolveAuditListLimit(
  limit: number | undefined,
): { ok: true; limit: number } | { ok: false; code: "invalid_input" } {
  if (limit === undefined) {
    return { ok: true, limit: AUDIT_LIST_DEFAULT_LIMIT };
  }
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > AUDIT_LIST_MAX_LIMIT
  ) {
    return { ok: false, code: "invalid_input" };
  }
  return { ok: true, limit };
}
