import { describe, expect, it } from "vitest";

import { isEvaluateIntent, prefersJobScopedTurn } from "./selection-chat-intent";
import {
  EVALUATE_CHIP_MESSAGE,
  EXPLAIN_CHIP_MESSAGE,
  JOB_QUEUE_CHIP_MESSAGE,
} from "./selection-copilot";

describe("prefersJobScopedTurn", () => {
  it("detects queue-level questions even when a row could be selected", () => {
    expect(prefersJobScopedTurn("Quantos inscritos?")).toBe(true);
    expect(prefersJobScopedTurn("Quem está em Interview?")).toBe(true);
    expect(prefersJobScopedTurn(JOB_QUEUE_CHIP_MESSAGE)).toBe(true);
    expect(prefersJobScopedTurn("Quem já tem insight pronto?")).toBe(true);
  });

  it("keeps per-person questions application-scoped", () => {
    expect(prefersJobScopedTurn("Qual a etapa atual desta pessoa?")).toBe(false);
    expect(prefersJobScopedTurn("Qual o currículo dela?")).toBe(false);
    expect(prefersJobScopedTurn(EXPLAIN_CHIP_MESSAGE)).toBe(false);
  });
});

describe("isEvaluateIntent", () => {
  it("matches the Avaliar chip and close variants", () => {
    expect(isEvaluateIntent(EVALUATE_CHIP_MESSAGE)).toBe(true);
    expect(isEvaluateIntent("avaliar esta inscrição")).toBe(true);
    expect(isEvaluateIntent("Por favor, avaliar esse candidato")).toBe(true);
  });

  it("does not treat generic avaliar questions as evaluate intent", () => {
    expect(isEvaluateIntent("como avaliar a qualidade do processo?")).toBe(false);
    expect(isEvaluateIntent("Quantos inscritos?")).toBe(false);
  });
});
