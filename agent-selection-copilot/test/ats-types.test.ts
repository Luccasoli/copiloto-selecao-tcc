import { describe, expect, it } from "vitest";

import { normalizeApplicationListPage } from "../src/ats-types.js";

describe("normalizeApplicationListPage", () => {
  it("reads nextCursor from page wrapper", () => {
    expect(
      normalizeApplicationListPage({
        data: [],
        page: { nextCursor: "cursor-2" },
      }),
    ).toEqual({
      data: [],
      nextCursor: "cursor-2",
      hasMore: true,
    });
  });

  it("falls back to legacy top-level nextCursor", () => {
    expect(
      normalizeApplicationListPage({
        data: [],
        nextCursor: null,
      }),
    ).toEqual({
      data: [],
      nextCursor: null,
      hasMore: false,
    });
  });
});
