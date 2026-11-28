/**
 * Aceite happy path NL / academic frontier: no LLM or copiloto orchestration inside be-ats.
 * MCP SDK imports in adapters are allowed (ADR 0009).
 *
 * Verificação estática: procura, no código de src/ e nas dependências do
 * package.json, referências a clientes de modelo de linguagem e aos dois
 * copilotos. Não executa o ATS; o isolamento em execução vem da arquitetura
 * (o copiloto só fala com o ATS por MCP).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..");

/** Pacotes dos copilotos e SDKs de modelo que o ATS não pode referenciar. */
const FORBIDDEN_PACKAGES = [
  "agent-job-creation-copilot",
  "agent-selection-copilot",
  "openai",
  "@langchain/",
  "langchain",
  "@google/genai",
  "@google/generative-ai",
  "@anthropic-ai/",
  "ollama",
];

/** Identificadores da integração antiga com modelo, removida do ATS. */
const FORBIDDEN = [
  ...FORBIDDEN_PACKAGES,
  "TurnPlanner",
  "OPENAI_API_KEY",
  "GEMINI_API_KEY",
  "createOpenAiTurnPlanner",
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
  it("source under src/ has no model client or copiloto package refs", () => {
    const files = walk(join(ROOT, "src"));
    const hits: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8").toLowerCase();
      for (const needle of FORBIDDEN) {
        if (text.includes(needle.toLowerCase())) {
          hits.push(`${file}: ${needle}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });

  it("package.json declares no model client or copiloto dependency", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as Record<
      string,
      Record<string, string> | undefined
    >;
    const deps = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
      ...Object.keys(pkg.optionalDependencies ?? {}),
      ...Object.keys(pkg.peerDependencies ?? {}),
    ];
    const hits = deps.filter((dep) =>
      FORBIDDEN_PACKAGES.some((needle) => dep.toLowerCase().includes(needle)),
    );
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
