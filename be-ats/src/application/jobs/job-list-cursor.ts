import { createHash } from "node:crypto";

import type { JobStatus } from "../../domain/jobs/job.js";

export const JOB_LIST_CURSOR_VERSION = 1;
export const JOB_LIST_DEFAULT_LIMIT = 20;
export const JOB_LIST_MAX_LIMIT = 100;

export interface JobListFilters {
  status?: JobStatus;
}

export interface JobListCursorPayload {
  v: typeof JOB_LIST_CURSOR_VERSION;
  createdAt: string;
  id: string;
  q: string;
}

export function hashJobListQuery(filters: JobListFilters): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        status: filters.status ?? null,
        order: ["createdAt:desc", "id:desc"],
      }),
    )
    .digest("hex");
}

export function encodeJobListCursor(input: {
  createdAt: Date;
  id: string;
  filters: JobListFilters;
}): string {
  const payload: JobListCursorPayload = {
    v: JOB_LIST_CURSOR_VERSION,
    createdAt: input.createdAt.toISOString(),
    id: input.id,
    q: hashJobListQuery(input.filters),
  };
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export type DecodeJobListCursorResult =
  | {
      ok: true;
      createdAt: Date;
      id: string;
    }
  | { ok: false; code: "invalid_cursor" };

export function decodeJobListCursor(
  cursor: string,
  filters: JobListFilters,
): DecodeJobListCursorResult {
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
    payload.v !== JOB_LIST_CURSOR_VERSION ||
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

  if (payload.q !== hashJobListQuery(filters)) {
    return { ok: false, code: "invalid_cursor" };
  }

  return {
    ok: true,
    createdAt,
    id: payload.id,
  };
}

export function resolveJobListLimit(
  limit: number | undefined,
): { ok: true; limit: number } | { ok: false; code: "invalid_input" } {
  if (limit === undefined) {
    return { ok: true, limit: JOB_LIST_DEFAULT_LIMIT };
  }
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > JOB_LIST_MAX_LIMIT
  ) {
    return { ok: false, code: "invalid_input" };
  }
  return { ok: true, limit };
}
