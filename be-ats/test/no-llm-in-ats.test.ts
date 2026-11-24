/**
 * Aceite happy path NL / academic frontier: no LLM or copiloto orchestration inside be-ats.
 * MCP SDK imports in adapters are allowed (ADR 0009).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..");
const FORBIDDEN = [
  "openai",
  "TurnPlanner",
  "OPENAI_API_KEY",
  "createOpenAiTurnPlanner",
  "agent-job-creation-copilot",
];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (
      name === "node_modules" ||
      name === "dist" ||
      name === ".git" ||
      name.endsWith(".test.ts")
    ) {
      continue;
    }
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) walk(path, out);
    else if (/\.(ts|js|mjs|cjs)$/.test(name)) out.push(path);
  }
  return out;
}

describe("be-ats never hosts LLM or copiloto orchestration", () => {
  it("source under src/ has no OpenAI / TurnPlanner / copiloto package refs", () => {
    const files = walk(join(ROOT, "src"));
    const hits: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const needle of FORBIDDEN) {
        if (text.includes(needle)) {
          hits.push(`${file}: ${needle}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });

  it("allows MCP SDK imports in adapters", () => {
    const files = walk(join(ROOT, "src/adapters"));
    const mcpImports = files.filter((file) =>
      readFileSync(file, "utf8").includes("@modelcontextprotocol"),
    );
    expect(mcpImports.length).toBeGreaterThan(0);
  });
});
