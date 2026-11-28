import { describe, expect, it } from "vitest";
import { mapCandidateDto } from "./candidate-mapper";

describe("candidate-mapper", () => {
  it("maps CandidateDto fields used by the portal", () => {
    expect(
      mapCandidateDto({
        id: "cand-1",
        name: "Ada Lovelace",
        email: "ada@example.com",
        version: 3,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
      }),
    ).toEqual({
      id: "cand-1",
      name: "Ada Lovelace",
      email: "ada@example.com",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
  });
});
