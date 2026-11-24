import { describe, expect, it } from "vitest";

import {
  decodeJobListCursor,
  encodeJobListCursor,
  resolveJobListLimit,
} from "../../src/application/jobs/job-list-cursor.js";

describe("job list cursor codec", () => {
  it("round-trips position and rejects mismatched filters", () => {
    const createdAt = new Date("2026-07-18T13:00:00.000Z");
    const cursor = encodeJobListCursor({
      createdAt,
      id: "11111111-1111-4111-8111-111111111111",
      filters: {},
    });

    expect(decodeJobListCursor(cursor, {})).toEqual({
      ok: true,
      createdAt,
      id: "11111111-1111-4111-8111-111111111111",
    });

    expect(decodeJobListCursor(cursor, { status: "open" })).toEqual({
      ok: false,
      code: "invalid_cursor",
    });
    expect(decodeJobListCursor("not-a-cursor", {})).toEqual({
      ok: false,
      code: "invalid_cursor",
    });
  });

  it("accepts limits from 1 to 100 and defaults to 20", () => {
    expect(resolveJobListLimit(undefined)).toEqual({ ok: true, limit: 20 });
    expect(resolveJobListLimit(1)).toEqual({ ok: true, limit: 1 });
    expect(resolveJobListLimit(100)).toEqual({ ok: true, limit: 100 });
    expect(resolveJobListLimit(0)).toEqual({ ok: false, code: "invalid_input" });
    expect(resolveJobListLimit(101)).toEqual({
      ok: false,
      code: "invalid_input",
    });
  });
});
