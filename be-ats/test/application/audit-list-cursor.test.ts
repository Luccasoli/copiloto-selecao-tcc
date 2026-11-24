import { describe, expect, it } from "vitest";

import {
  decodeAuditListCursor,
  encodeAuditListCursor,
  resolveAuditListLimit,
} from "../../src/application/audit/audit-list-cursor.js";

describe("audit list cursor codec", () => {
  it("round-trips position and rejects mismatched filters", () => {
    const occurredAt = new Date("2026-07-18T13:00:00.000Z");
    const cursor = encodeAuditListCursor({
      occurredAt,
      operationId: "11111111-1111-4111-8111-111111111111",
      filters: {},
    });

    expect(decodeAuditListCursor(cursor, {})).toEqual({
      ok: true,
      occurredAt,
      operationId: "11111111-1111-4111-8111-111111111111",
    });

    expect(
      decodeAuditListCursor(cursor, { result: "succeeded" }),
    ).toEqual({
      ok: false,
      code: "invalid_cursor",
    });
    expect(decodeAuditListCursor("not-a-cursor", {})).toEqual({
      ok: false,
      code: "invalid_cursor",
    });
  });

  it("accepts limits from 1 to 100 and defaults to 20", () => {
    expect(resolveAuditListLimit(undefined)).toEqual({ ok: true, limit: 20 });
    expect(resolveAuditListLimit(1)).toEqual({ ok: true, limit: 1 });
    expect(resolveAuditListLimit(100)).toEqual({ ok: true, limit: 100 });
    expect(resolveAuditListLimit(0)).toEqual({
      ok: false,
      code: "invalid_input",
    });
    expect(resolveAuditListLimit(101)).toEqual({
      ok: false,
      code: "invalid_input",
    });
  });
});
