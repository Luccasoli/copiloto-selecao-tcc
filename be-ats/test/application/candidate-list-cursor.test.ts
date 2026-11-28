import { describe, expect, it } from "vitest";

import {
  decodeCandidateListCursor,
  encodeCandidateListCursor,
  hashCandidateListQuery,
  resolveCandidateListLimit,
} from "../../src/application/candidates/candidate-list-cursor.js";
import {
  buildCandidateEtag,
  parseCandidateIfMatch,
} from "../../src/adapters/http/candidate-etag.js";

describe("Candidate list cursor", () => {
  it("round-trips position and rejects mismatched filters", () => {
    const createdAt = new Date("2026-07-18T13:00:00.000Z");
    const cursor = encodeCandidateListCursor({
      createdAt,
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      filters: { q: "ada" },
    });

    expect(decodeCandidateListCursor(cursor, { q: "ada" })).toEqual({
      ok: true,
      createdAt,
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    });
    expect(decodeCandidateListCursor(cursor, { q: "other" })).toEqual({
      ok: false,
      code: "invalid_cursor",
    });
    expect(hashCandidateListQuery({ q: "ada" })).not.toBe(
      hashCandidateListQuery({}),
    );
  });

  it("resolves default and bounded limits", () => {
    expect(resolveCandidateListLimit(undefined)).toEqual({
      ok: true,
      limit: 20,
    });
    expect(resolveCandidateListLimit(0)).toEqual({
      ok: false,
      code: "invalid_input",
    });
  });
});

describe("Candidate ETag", () => {
  it("builds and parses strong ETags", () => {
    const etag = buildCandidateEtag({
      candidateId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      version: 2,
    });
    expect(etag).toBe(
      '"candidate:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa:2"',
    );
    expect(parseCandidateIfMatch(etag)).toEqual({
      ok: true,
      candidateId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      version: 2,
    });
    expect(parseCandidateIfMatch(undefined)).toEqual({
      ok: false,
      code: "if_match_required",
    });
  });
});
