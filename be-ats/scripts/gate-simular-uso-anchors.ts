/**
 * Verify-time check that simular-uso.md still has história operacional step headings.
 * Kept out of the Compose demo image (ADR 0003).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { SIMULAR_USO_PART1_STEP_ANCHORS } from "../src/demo/simular-uso-part1-anchors.js";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const docPath = path.join(repoRoot, "docs/onboarding/simular-uso.md");
const markdown = readFileSync(docPath, "utf8");

const missing: string[] = [];
for (const anchor of SIMULAR_USO_PART1_STEP_ANCHORS) {
  const pattern = new RegExp(`^## ${anchor.replaceAll(".", "\\.")}\\b`, "m");
  if (!pattern.test(markdown)) {
    missing.push(anchor);
  }
}

if (missing.length > 0) {
  throw new Error(
    `simular-uso.md missing história operacional headings for: ${missing.join(", ")}`,
  );
}

console.info(
  `simular-uso história operacional anchors ok (${String(SIMULAR_USO_PART1_STEP_ANCHORS.length)})`,
);
