import { describe, expect, it } from "vitest";

import {
  decodeApplicationListCursor,
  encodeApplicationListCursor,
  resolveApplicationListLimit,
} from "../../src/application/applications/application-list-cursor.js";

describe("application list cursor codec", () => {
  it("round-trips position and rejects mismatched filters", () => {
    const createdAt = new Date("2026-07-18T13:00:00.000Z");
    const cursor = encodeApplicationListCursor({
      createdAt,
      id: "11111111-1111-4111-8111-111111111111",
      filters: {},
    });

    expect(decodeApplicationListCursor(cursor, {})).toEqual({
      ok: true,
      createdAt,
      id: "11111111-1111-4111-8111-111111111111",
    });

    expect(
      decodeApplicationListCursor(cursor, {
        status: "active",
      }),
    ).toEqual({
      ok: false,
      code: "invalid_cursor",
    });
    expect(decodeApplicationListCursor("not-a-cursor", {})).toEqual({
      ok: false,
      code: "invalid_cursor",
    });
  });

  it("binds all filter dimensions into the cursor hash", () => {
    const createdAt = new Date("2026-07-18T13:00:00.000Z");
    const filters = {
      jobId: "22222222-2222-4222-8222-222222222222",
      candidateId: "33333333-3333-4333-8333-333333333333",
      status: "hired" as const,
      currentStageId: "44444444-4444-4444-8444-444444444444",
    };
    const cursor = encodeApplicationListCursor({
      createdAt,
      id: "11111111-1111-4111-8111-111111111111",
      filters,
    });

    expect(decodeApplicationListCursor(cursor, filters)).toEqual({
      ok: true,
      createdAt,
      id: "11111111-1111-4111-8111-111111111111",
    });
    expect(
      decodeApplicationListCursor(cursor, {
        ...filters,
        status: "active",
      }),
    ).toEqual({
      ok: false,
      code: "invalid_cursor",
    });
  });

  it("accepts limits from 1 to 100 and defaults to 20", () => {
    expect(resolveApplicationListLimit(undefined)).toEqual({
      ok: true,
      limit: 20,
    });
    expect(resolveApplicationListLimit(1)).toEqual({ ok: true, limit: 1 });
    expect(resolveApplicationListLimit(100)).toEqual({ ok: true, limit: 100 });
    expect(resolveApplicationListLimit(0)).toEqual({
      ok: false,
      code: "invalid_input",
    });
    expect(resolveApplicationListLimit(101)).toEqual({
      ok: false,
      code: "invalid_input",
    });
  });
});
