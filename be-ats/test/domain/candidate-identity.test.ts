import { describe, expect, it } from "vitest";

import {
  createCandidate,
  normalizeCandidateEmail,
  normalizeCandidateName,
  updateCandidate,
  type Candidate,
} from "../../src/domain/candidates/candidate.js";

const FIXED_NOW = new Date("2026-07-18T13:00:00.000Z");
const LATER = new Date("2026-07-18T14:00:00.000Z");
const CANDIDATE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("Candidate identity [ATS-DOM-009]", () => {
  it("creates a Candidate with non-empty name, normalized unique email, UUID, timestamps and version", () => {
    const created = createCandidate({
      name: "Ada Lovelace",
      email: "Ada.Lovelace@Example.COM",
      createId: () => CANDIDATE_ID,
      now: () => FIXED_NOW,
    });

    expect(created).toEqual({
      ok: true,
      candidate: {
        id: CANDIDATE_ID,
        name: "Ada Lovelace",
        normalizedName: "ada lovelace",
        email: "Ada.Lovelace@Example.COM",
        normalizedEmail: "ada.lovelace@example.com",
        version: 1,
        createdAt: FIXED_NOW,
        updatedAt: FIXED_NOW,
      },
    });
  });

  it("rejects blank names and invalid emails", () => {
    expect(
      createCandidate({
        name: "   ",
        email: "ada@example.com",
        createId: () => CANDIDATE_ID,
        now: () => FIXED_NOW,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      createCandidate({
        name: "Ada",
        email: "not-an-email",
        createId: () => CANDIDATE_ID,
        now: () => FIXED_NOW,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });
  });

  it("normalizes name and email by trimming and lowercasing without stripping accents", () => {
    expect(normalizeCandidateName("  José Silva  ")).toBe("josé silva");
    expect(normalizeCandidateEmail("  José.Silva@Example.COM  ")).toBe(
      "josé.silva@example.com",
    );
  });

  it("updates name or email with expectedVersion and bumps version", () => {
    const candidate = existingCandidate();

    const updated = updateCandidate({
      candidate,
      expectedVersion: 1,
      name: "Augusta Ada",
      email: "augusta@example.com",
      now: () => LATER,
    });

    expect(updated).toEqual({
      ok: true,
      candidate: {
        ...candidate,
        name: "Augusta Ada",
        normalizedName: "augusta ada",
        email: "augusta@example.com",
        normalizedEmail: "augusta@example.com",
        version: 2,
        updatedAt: LATER,
      },
    });
  });

  it("rejects version conflicts and invalid identity updates", () => {
    const candidate = existingCandidate();

    expect(
      updateCandidate({
        candidate,
        expectedVersion: 99,
        name: "Other",
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "version_conflict" });

    expect(
      updateCandidate({
        candidate,
        expectedVersion: 1,
        name: "   ",
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });
  });
});

function existingCandidate(): Candidate {
  const created = createCandidate({
    name: "Ada Lovelace",
    email: "ada@example.com",
    createId: () => CANDIDATE_ID,
    now: () => FIXED_NOW,
  });
  if (!created.ok) {
    throw new Error("expected Candidate");
  }
  return created.candidate;
}
