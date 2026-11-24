import { describe, expect, it } from "vitest";

import { CONFIRM_CHIP_MESSAGE, isConfirmIntent } from "../src/confirm-intent.js";

describe("isConfirmIntent", () => {
  it.each([
    CONFIRM_CHIP_MESSAGE,
    "aceito",
    "Aceito, pode salvar",
    "ok, pode gravar",
    "concordo, confirma a avaliação",
    "pode confirmar",
    "salva essa avaliação",
    "aceito a sugestão",
  ])("recognizes %j", (message) => {
    expect(isConfirmIntent(message)).toBe(true);
  });

  it.each([
    "não salve ainda",
    "ainda não, quero revisar",
    "não aceito essa nota",
    "espera, não confirma",
    "Avaliar esta pessoa",
    "Por que esta sugestão?",
    "o que ela respondeu na triagem?",
    "como confirmo a avaliação depois?",
    "",
  ])("does not treat %j as confirmation", (message) => {
    expect(isConfirmIntent(message)).toBe(false);
  });
});
