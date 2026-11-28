import { createHash } from "node:crypto";

export const CANDIDATE_LIST_CURSOR_VERSION = 1;
export const CANDIDATE_LIST_DEFAULT_LIMIT = 20;
export const CANDIDATE_LIST_MAX_LIMIT = 100;

export interface CandidateListFilters {
  q?: string;
}

export interface CandidateListCursorPayload {
  v: typeof CANDIDATE_LIST_CURSOR_VERSION;
  createdAt: string;
  id: string;
  q: string;
}

export function hashCandidateListQuery(filters: CandidateListFilters): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        q: filters.q ?? null,
        order: ["createdAt:desc", "id:desc"],
      }),
    )
    .digest("hex");
}

export function encodeCandidateListCursor(input: {
  createdAt: Date;
  id: string;
  filters: CandidateListFilters;
}): string {
  const payload: CandidateListCursorPayload = {
    v: CANDIDATE_LIST_CURSOR_VERSION,
    createdAt: input.createdAt.toISOString(),
    id: input.id,
    q: hashCandidateListQuery(input.filters),
  };
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export type DecodeCandidateListCursorResult =
  | {
      ok: true;
      createdAt: Date;
      id: string;
    }
  | { ok: false; code: "invalid_cursor" };

export function decodeCandidateListCursor(
  cursor: string,
  filters: CandidateListFilters,
): DecodeCandidateListCursorResult {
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
    payload.v !== CANDIDATE_LIST_CURSOR_VERSION ||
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

  if (payload.q !== hashCandidateListQuery(filters)) {
    return { ok: false, code: "invalid_cursor" };
  }

  return {
    ok: true,
    createdAt,
    id: payload.id,
  };
}

export function resolveCandidateListLimit(
  limit: number | undefined,
): { ok: true; limit: number } | { ok: false; code: "invalid_input" } {
  if (limit === undefined) {
    return { ok: true, limit: CANDIDATE_LIST_DEFAULT_LIMIT };
  }
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > CANDIDATE_LIST_MAX_LIMIT
  ) {
    return { ok: false, code: "invalid_input" };
  }
  return { ok: true, limit };
}
