import { createHash } from "node:crypto";

export const JOB_TEMPLATE_LIST_CURSOR_VERSION = 1;
export const JOB_TEMPLATE_LIST_DEFAULT_LIMIT = 20;
export const JOB_TEMPLATE_LIST_MAX_LIMIT = 100;

export type JobTemplateListFilters = Record<string, never>;

export interface JobTemplateListCursorPayload {
  v: typeof JOB_TEMPLATE_LIST_CURSOR_VERSION;
  createdAt: string;
  id: string;
  q: string;
}

export function hashJobTemplateListQuery(
  filters: JobTemplateListFilters,
): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        ...filters,
        order: ["createdAt:desc", "id:desc"],
      }),
    )
    .digest("hex");
}

export function encodeJobTemplateListCursor(input: {
  createdAt: Date;
  id: string;
  filters: JobTemplateListFilters;
}): string {
  const payload: JobTemplateListCursorPayload = {
    v: JOB_TEMPLATE_LIST_CURSOR_VERSION,
    createdAt: input.createdAt.toISOString(),
    id: input.id,
    q: hashJobTemplateListQuery(input.filters),
  };
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export type DecodeJobTemplateListCursorResult =
  | {
      ok: true;
      createdAt: Date;
      id: string;
    }
  | { ok: false; code: "invalid_cursor" };

export function decodeJobTemplateListCursor(
  cursor: string,
  filters: JobTemplateListFilters,
): DecodeJobTemplateListCursorResult {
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
    payload.v !== JOB_TEMPLATE_LIST_CURSOR_VERSION ||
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

  if (payload.q !== hashJobTemplateListQuery(filters)) {
    return { ok: false, code: "invalid_cursor" };
  }

  return {
    ok: true,
    createdAt,
    id: payload.id,
  };
}

export function resolveJobTemplateListLimit(
  limit: number | undefined,
): { ok: true; limit: number } | { ok: false; code: "invalid_input" } {
  if (limit === undefined) {
    return { ok: true, limit: JOB_TEMPLATE_LIST_DEFAULT_LIMIT };
  }
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > JOB_TEMPLATE_LIST_MAX_LIMIT
  ) {
    return { ok: false, code: "invalid_input" };
  }
  return { ok: true, limit };
}
