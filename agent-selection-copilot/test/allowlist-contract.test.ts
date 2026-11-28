import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { SELECTION_COPILOT_ALLOWED_OPERATIONS } from "../src/config.js";

/**
 * The ATS seeds the copilot's Actor from
 * `be-ats/src/demo/seed-constants.ts` → SEED_SELECTION_COPILOT.allowedOperations.
 * Read from that file, not from a copy here, so a change on either
 * side breaks this test. The running database is checked at startup instead
 * (`ats-mcp-adapter.ts`).
 */
const SEED_CONSTANTS = fileURLToPath(
  new URL("../../be-ats/src/demo/seed-constants.ts", import.meta.url),
);

function readSeedSelectionAllowlist(source: string): string[] {
  const block = /export const SEED_SELECTION_COPILOT = \{[\s\S]*?allowedOperations:\s*\[([\s\S]*?)\]/.exec(
    source,
  );
  if (block === null) {
    throw new Error("SEED_SELECTION_COPILOT.allowedOperations not found in be-ats seed-constants.ts");
  }
  return [...block[1]!.matchAll(/"([^"]+)"/g)].map((match) => match[1]!);
}

describe("selection copilot allowlist contract", () => {
  it("matches be-ats SEED_SELECTION_COPILOT.allowedOperations, read from the ATS source", () => {
    const atsAllowlist = readSeedSelectionAllowlist(readFileSync(SEED_CONSTANTS, "utf8"));
    expect(atsAllowlist.length).toBeGreaterThan(0);
    expect([...SELECTION_COPILOT_ALLOWED_OPERATIONS].sort()).toEqual([...atsAllowlist].sort());
  });

  it("the reader sees a divergence instead of passing silently", () => {
    const source = `export const SEED_SELECTION_COPILOT = {
  id: "x",
  allowedOperations: [
    "listApplications",
    "getApplication",
    "getJob",
    "submitEvaluation",
    "moveApplicationToStage",
  ] as const,
} as const;`;
    expect(readSeedSelectionAllowlist(source)).toContain("moveApplicationToStage");
    expect(readSeedSelectionAllowlist(source).sort()).not.toEqual(
      [...SELECTION_COPILOT_ALLOWED_OPERATIONS].sort(),
    );
    expect(() => readSeedSelectionAllowlist("export const OTHER = {};")).toThrow(/not found/);
  });
});
