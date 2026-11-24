import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const RULE_PATTERN = /\*\*(ATS-[A-Z]+-\d+):\*\*/g;
const REFERENCE_PATTERN = /ATS-[A-Z]+-\d+/g;

function walk(dir: string): string[] {
  const entries = readdirSync(dir);
  const files: string[] = [];
  for (const entry of entries) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      files.push(...walk(path));
    } else if (path.endsWith(".ts") || path.endsWith(".md")) {
      files.push(path);
    }
  }
  return files;
}

describe("spec rule traceability gate", () => {
  it("links every mandatory ATS rule to at least one test [ATS-ARC-003]", () => {
    const spec = readFileSync(
      "docs/especificacao/spec.md",
      "utf8",
    );
    const required = [...spec.matchAll(RULE_PATTERN)].map((match) => match[1]);
    expect(required.length).toBeGreaterThan(50);

    const testCorpus = walk("test")
      .filter((path) => path.endsWith(".test.ts"))
      .map((path) => readFileSync(path, "utf8"))
      .join("\n");

    const referenced = new Set(testCorpus.match(REFERENCE_PATTERN) ?? []);
    const missing = required.filter((rule) => !referenced.has(rule ?? ""));

    expect(missing).toEqual([]);
  });
});
