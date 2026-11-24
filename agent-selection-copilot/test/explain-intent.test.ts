import { describe, expect, it } from "vitest";

import {
  EXPLAIN_CHIP_MESSAGE,
  isExplainIntent,
} from "../src/explain-intent.js";

describe("isExplainIntent", () => {
  it("recognizes the Explicar chip and close variants", () => {
    expect(isExplainIntent(EXPLAIN_CHIP_MESSAGE)).toBe(true);
    expect(isExplainIntent("Por que esta sugestão?")).toBe(true);
    expect(isExplainIntent("por que essa sugestão")).toBe(true);
    expect(isExplainIntent("Explique esta sugestão")).toBe(true);
    expect(isExplainIntent("Por que esta recomendação?")).toBe(true);
  });

  it("ignores queue, evaluate, and generic questions", () => {
    expect(isExplainIntent("Quantos inscritos temos?")).toBe(false);
    expect(isExplainIntent("Avaliar esta pessoa")).toBe(false);
    expect(isExplainIntent("Qual a etapa atual desta pessoa?")).toBe(false);
    expect(isExplainIntent("Inscritos desta vaga")).toBe(false);
  });
});
