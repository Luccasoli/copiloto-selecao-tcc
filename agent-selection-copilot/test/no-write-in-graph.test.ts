/**
 * Side-effect control (proposal, property 4): the evaluation and audit graphs,
 * the audit flow and the experiment runner have no path to an ATS write.
 * Checked on the transitive closure of relative imports, not on object shape.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "..", "src");

/** Modules that can reach the ATS (MCP client) or write an Evaluation. */
const WRITE_CAPABLE = ["ats-evaluation-writer.ts", "ats-mcp-client.ts", "ats-mcp-adapter.ts", "confirm-insight.ts"];

const ENTRY_POINTS = [
  ...readdirSync(join(SRC, "graph")).filter((name) => name.endsWith(".ts")).map((name) => join(SRC, "graph", name)),
  ...readdirSync(join(SRC, "experiment")).filter((name) => name.endsWith(".ts")).map((name) => join(SRC, "experiment", name)),
  join(SRC, "audit-application.ts"),
];

function relativeImports(file: string): string[] {
  const text = readFileSync(file, "utf8");
  const specifiers = [...text.matchAll(/from\s+["'](\.{1,2}\/[^"']+)["']/gu)].map((match) => match[1]!);
  return specifiers
    .map((specifier) => resolve(dirname(file), specifier.replace(/\.js$/u, ".ts")))
    .filter((path) => existsSync(path));
}

function closure(entry: string): Map<string, string> {
  // module → the module that first imported it (to explain a violation)
  const seen = new Map<string, string>([[entry, "(entrada)"]]);
  const queue = [entry];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const next of relativeImports(current)) {
      if (!seen.has(next)) {
        seen.set(next, current);
        queue.push(next);
      }
    }
  }
  return seen;
}

describe("no ATS write path from the graphs, the audit or the experiment", () => {
  it.each(ENTRY_POINTS.map((path) => [relative(SRC, path), path]))("%s", (_name, entry) => {
    const violations: string[] = [];
    for (const [module, importer] of closure(entry)) {
      if (WRITE_CAPABLE.some((name) => module.endsWith(`/${name}`))) {
        violations.push(`${relative(SRC, module)} (importado por ${relative(SRC, importer)})`);
      }
      if (readFileSync(module, "utf8").includes("submitEvaluation(")) {
        violations.push(`${relative(SRC, module)} chama submitEvaluation`);
      }
    }
    expect(violations).toEqual([]);
  });

  it("the write-capable modules exist (the check is not vacuous)", () => {
    for (const name of WRITE_CAPABLE) {
      expect(existsSync(join(SRC, name)), name).toBe(true);
    }
    const confirm = closure(join(SRC, "confirm-insight.ts"));
    expect([...confirm.keys()].some((module) => module.endsWith("/ats-evaluation-writer.ts"))).toBe(true);
  });
});
