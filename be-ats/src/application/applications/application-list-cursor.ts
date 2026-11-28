import { createHash } from "node:crypto";

import type { ApplicationStatus } from "../../domain/applications/application.js";

export const APPLICATION_LIST_CURSOR_VERSION = 1;
export const APPLICATION_LIST_DEFAULT_LIMIT = 20;
export const APPLICATION_LIST_MAX_LIMIT = 100;

export interface ApplicationListFilters {
  jobId?: string;
  candidateId?: string;
  status?: ApplicationStatus;
  currentStageId?: string;
}

export interface ApplicationListCursorPayload {
  v: typeof APPLICATION_LIST_CURSOR_VERSION;
  createdAt: string;
  id: string;
  q: string;
}

export function hashApplicationListQuery(
  filters: ApplicationListFilters,
): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        jobId: filters.jobId ?? null,
        candidateId: filters.candidateId ?? null,
        status: filters.status ?? null,
        currentStageId: filters.currentStageId ?? null,
        order: ["createdAt:desc", "id:desc"],
      }),
    )
    .digest("hex");
}

export function encodeApplicationListCursor(input: {
  createdAt: Date;
  id: string;
  filters: ApplicationListFilters;
}): string {
  const payload: ApplicationListCursorPayload = {
    v: APPLICATION_LIST_CURSOR_VERSION,
    createdAt: input.createdAt.toISOString(),
    id: input.id,
    q: hashApplicationListQuery(input.filters),
  };
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export type DecodeApplicationListCursorResult =
  | {
      ok: true;
      createdAt: Date;
      id: string;
    }
  | { ok: false; code: "invalid_cursor" };

export function decodeApplicationListCursor(
  cursor: string,
  filters: ApplicationListFilters,
): DecodeApplicationListCursorResult {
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
    !("createdAt" in parsed) ||
    !("id" in parsed) ||
    !("q" in parsed)
  ) {
    return { ok: false, code: "invalid_cursor" };
  }

  const payload = parsed as {
    v?: unknown;
    createdAt?: unknown;
    id?: unknown;
    q?: unknown;
  };
  if (
    payload.v !== APPLICATION_LIST_CURSOR_VERSION ||
    typeof payload.createdAt !== "string" ||
    typeof payload.id !== "string" ||
    typeof payload.q !== "string"
  ) {
    return { ok: false, code: "invalid_cursor" };
  }

  const createdAt = new Date(payload.createdAt);
  if (Number.isNaN(createdAt.getTime())) {
    return { ok: false, code: "invalid_cursor" };
  }

  if (payload.q !== hashApplicationListQuery(filters)) {
    return { ok: false, code: "invalid_cursor" };
  }

  return {
    ok: true,
    createdAt,
    id: payload.id,
  };
}

export function resolveApplicationListLimit(
  limit: number | undefined,
): { ok: true; limit: number } | { ok: false; code: "invalid_input" } {
  if (limit === undefined) {
    return { ok: true, limit: APPLICATION_LIST_DEFAULT_LIMIT };
  }
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > APPLICATION_LIST_MAX_LIMIT
  ) {
    return { ok: false, code: "invalid_input" };
  }
  return { ok: true, limit };
}
