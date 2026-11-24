import { describe, expect, it } from "vitest";

import {
  EVALUATE_CHIP_MESSAGE,
  isEvaluateIntent,
} from "../src/evaluate-intent.js";

describe("isEvaluateIntent", () => {
  it("recognizes the Avaliar chip and close variants", () => {
    expect(isEvaluateIntent(EVALUATE_CHIP_MESSAGE)).toBe(true);
    expect(isEvaluateIntent("Avaliar esta pessoa")).toBe(true);
    expect(isEvaluateIntent("avaliar esta inscrição")).toBe(true);
    expect(isEvaluateIntent("Por favor, avaliar esse candidato")).toBe(true);
  });

  it("ignores queue and generic questions", () => {
    expect(isEvaluateIntent("Quantos inscritos temos?")).toBe(false);
    expect(isEvaluateIntent("Qual a etapa atual desta pessoa?")).toBe(false);
    expect(isEvaluateIntent("Inscritos desta vaga")).toBe(false);
  });
});
