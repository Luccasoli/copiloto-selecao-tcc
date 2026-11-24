import { describe, expect, it } from "vitest";

import { isHelpIntent } from "../src/help-intent.js";

describe("isHelpIntent", () => {
  it.each([
    "o que vc consegue faezr?",
    "O que você pode fazer?",
    "o que você sabe fazer",
    "como você funciona?",
    "como vc pode ajudar?",
    "pra que você serve?",
    "quais são suas funções?",
    "ajuda",
  ])("reconhece pergunta sobre o copiloto: %s", (message) => {
    expect(isHelpIntent(message)).toBe(true);
  });

  it.each([
    "Quem está inscrito nesta vaga?",
    "Quantos inscritos em cada etapa?",
    "o que a Morgan respondeu na triagem?",
    "preciso de ajuda com a fila",
    "",
  ])("não confunde com pergunta sobre a fila: %s", (message) => {
    expect(isHelpIntent(message)).toBe(false);
  });
});

describe("pergunta de ajuda no panorama da vaga", () => {
  it("responde com texto fixo, sem ler o ATS nem chamar o modelo", async () => {
    const { handleChatTurn } = await import("../src/chat-turn.js");
    const fail = () => {
      throw new Error("não deveria ser chamado");
    };
    const result = await handleChatTurn(
      {
        jobId: "10000000-0000-4000-8000-000000000006",
        delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        message: "o que vc consegue faezr?",
      },
      {
        readers: { getJob: fail, listApplications: fail, getApplication: fail } as never,
        llm: { answer: fail, answerJobQueue: fail } as never,
        jobApplicationListLimit: 50,
      },
    );
    expect(result).toMatchObject({ ok: true, value: { card: { kind: "help" }, llm: { enabled: false } } });
  });
});
