import { describe, expect, it, vi } from "vitest";

import { INTENT_PHRASES } from "../src/intent-phrases.js";
import {
  matchIntentPattern,
  parseIntentAnswer,
  routeIntent,
  type ChatIntent,
  type IntentClassifier,
} from "../src/intent-router.js";

function classifierAnswering(intent: ChatIntent) {
  const classify = vi.fn<IntentClassifier["classify"]>(async () => intent);
  return { classify };
}

describe("conjunto de frases rotuladas", () => {
  it("tem 30 frases e cobre todas as rotas", () => {
    expect(INTENT_PHRASES).toHaveLength(30);
    const routes = new Set(INTENT_PHRASES.map((phrase) => phrase.expected));
    expect([...routes].sort()).toEqual(["audit", "confirm", "evaluate", "explain", "free"]);
  });

  it.each(INTENT_PHRASES)("padrão nunca escolhe rota errada: $message", ({ message, expected }) => {
    const matched = matchIntentPattern(message);
    expect(matched === null || matched === expected).toBe(true);
  });

  it("os padrões sozinhos já cobrem parte das frases; o resto fica para o modelo", () => {
    const byPattern = INTENT_PHRASES.filter((phrase) => matchIntentPattern(phrase.message) !== null);
    expect(byPattern).toHaveLength(9);
    expect(byPattern.length).toBeLessThan(INTENT_PHRASES.length);
  });
});

describe("routeIntent", () => {
  it("usa o padrão e não chama o modelo quando casa", async () => {
    const classifier = classifierAnswering("free");
    await expect(routeIntent("aceito, pode salvar", classifier)).resolves.toEqual({
      intent: "confirm",
      source: "pattern",
    });
    expect(classifier.classify).not.toHaveBeenCalled();
  });

  it("sem padrão, usa a escolha do modelo", async () => {
    await expect(routeIntent("dá uma nota para o perfil dela", classifierAnswering("evaluate"))).resolves.toEqual({
      intent: "evaluate",
      source: "llm",
    });
  });

  it("sem modelo, cai na pergunta livre", async () => {
    await expect(routeIntent("manda ver, grava aí", null)).resolves.toEqual({
      intent: "free",
      source: "fallback",
    });
  });

  it("falha do modelo vira pergunta livre", async () => {
    const classifier = { classify: vi.fn(async () => Promise.reject(new Error("timeout"))) };
    await expect(routeIntent("manda ver", classifier)).resolves.toEqual({ intent: "free", source: "fallback" });
  });

  it.each(["o que acontece se eu gravar?", "espera, quero revisar antes de gravar"])(
    "veta confirmar do modelo com negação ou pergunta: %s",
    async (message) => {
      await expect(routeIntent(message, classifierAnswering("confirm"))).resolves.toEqual({
        intent: "free",
        source: "fallback",
      });
    },
  );

  it("“sim” confirma só quando o chat acabou de perguntar", async () => {
    const classifier = classifierAnswering("free");
    await expect(routeIntent("sim", classifier, { awaitingConfirmation: true })).resolves.toEqual({
      intent: "confirm",
      source: "reply",
    });
    await expect(routeIntent("sim", classifier)).resolves.toEqual({ intent: "free", source: "llm" });
    await expect(routeIntent("sim, mas não agora", classifier, { awaitingConfirmation: true })).resolves.toEqual({
      intent: "free",
      source: "llm",
    });
  });
});

describe("resposta à pergunta de confirmação", () => {
  it.each(["sim", "Sim!", "s", "ok", "confirmo.", "pode gravar", "pode", "isso"])(
    "aceita resposta curta e inequívoca: %s",
    async (message) => {
      await expect(
        routeIntent(message, classifierAnswering("free"), { awaitingConfirmation: true }),
      ).resolves.toEqual({ intent: "confirm", source: "reply" });
    },
  );

  it.each([
    "pode esperar",
    "pode aguardar um pouco",
    "ok, mas deixa pra depois",
    "sim, mas espera",
    "isso, mas mais tarde",
    "pode, mas ainda não",
    "ok, deixa pra depois",
  ])("hesitação nunca confirma, mesmo se o modelo ler “confirm”: %s", async (message) => {
    const decision = await routeIntent(message, classifierAnswering("confirm"), {
      awaitingConfirmation: true,
    });
    expect(decision.intent).not.toBe("confirm");
  });
});

describe("parseIntentAnswer", () => {
  it.each([
    ["evaluate", "evaluate"],
    [" Confirm.\n", "confirm"],
    ["explain", "explain"],
    ["avaliar", "free"],
    ["confirm evaluate", "free"],
    ["", "free"],
  ])("%j → %s", (raw, expected) => {
    expect(parseIntentAnswer(raw)).toBe(expected);
  });
});
