import { describe, expect, it } from "vitest";

import { locateEvidence, toOriginalSpan } from "../src/graph/evidence-locator.js";
import { redact } from "../src/graph/redact.js";

const ORIGINAL =
  "Ana Souza (ana@example.com) — formada em Computação. Eleita coordenadora do núcleo de TypeScript em 2023.";

function source(text = ORIGINAL) {
  return { original: text, redaction: redact({ text, known: { name: "Ana Souza", email: "ana@example.com" } }) };
}

describe("toOriginalSpan", () => {
  it("shifts offsets past placeholders and widens spans that cut through one", () => {
    const { redaction } = source();
    const start = redaction.text.indexOf("formado(a)");
    const end = start + "formado(a) em Computação".length;
    const [originalStart, originalEnd] = toOriginalSpan(redaction, start, end);
    expect(ORIGINAL.slice(originalStart, originalEnd)).toBe("formada em Computação");

    const inside = redaction.text.indexOf("[NOME]") + 2;
    expect(toOriginalSpan(redaction, inside, inside + 1)).toEqual([0, "Ana Souza".length]);
  });
});

describe("locateEvidence", () => {
  it("maps a verbatim quote with placeholders back to the original text", () => {
    expect(
      locateEvidence("eleito(a) coordenador(a) do núcleo de TypeScript", [source()]),
    ).toBe("Eleita coordenadora do núcleo de TypeScript");
    expect(locateEvidence("[NOME] ([EMAIL])", [source()])).toBe("Ana Souza (ana@example.com)");
  });

  it("tolerates case, accents, extra whitespace, quotes and ellipsis", () => {
    expect(
      locateEvidence("“…ELEITO(A)   coordenador(a) do nucleo…”", [source()]),
    ).toBe("Eleita coordenadora do núcleo");
  });

  it("searches every source in order (resume, then screening answers)", () => {
    const screening = source("Sou a Ana e gosto de testes automatizados.");
    expect(locateEvidence("gosto de testes automatizados", [source(), screening])).toBe(
      "gosto de testes automatizados",
    );
  });

  it("returns null for paraphrases and too-short quotes", () => {
    expect(locateEvidence("liderou um grupo de estudos", [source()])).toBeNull();
    expect(locateEvidence("em", [source()])).toBeNull();
  });
});
