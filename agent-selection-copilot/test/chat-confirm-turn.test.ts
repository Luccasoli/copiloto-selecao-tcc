import { describe, expect, it, vi } from "vitest";

import type { AtsEvaluationWriter } from "../src/ats-evaluation-writer.js";
import type { AtsSelectionReaders } from "../src/ats-readers.js";
import { handleChatTurn, parseChatTurnBody, type HandleChatTurnDeps } from "../src/chat-turn.js";
import { createMemoryInsightStore } from "../src/insights/memory-store.js";
import type { SimpleLlmResponder } from "../src/llm/simple-completion.js";
import {
  FIXTURE_APPLICATION_ID,
  FIXTURE_CRITERION_DESIGN_ID,
  FIXTURE_CRITERION_TS_ID,
  FIXTURE_JOB_ID,
  FIXTURE_RECRUITER_ID,
  FIXTURE_STAGE_SCREENING_ID,
  fixtureApplicationDetail,
} from "./fixtures/application-detail.js";

const EVALUATION_ID = "80000000-0000-4000-8000-000000000001";
const OTHER_APPLICATION_ID = "20000000-0000-4000-8000-000000000009";

function draftFor(insightId: string) {
  return {
    insightId,
    recommendation: "yes" as const,
    responses: [
      { criterionId: FIXTURE_CRITERION_TS_ID, score: 4, evidence: "Edited evidence" },
      { criterionId: FIXTURE_CRITERION_DESIGN_ID, score: 3, evidence: "Mentions APIs" },
    ],
  };
}

async function seed(applicationId = FIXTURE_APPLICATION_ID) {
  const insights = createMemoryInsightStore();
  const insight = await insights.upsert({
    jobId: FIXTURE_JOB_ID,
    applicationId,
    stageId: FIXTURE_STAGE_SCREENING_ID,
    criteriaVersion: 2,
    status: "pronto",
    suggestedEvaluation: {
      recommendation: "yes",
      recommendationRationale: "Bom alinhamento.",
      responses: [
        { criterionId: FIXTURE_CRITERION_TS_ID, criterionName: "TypeScript", score: 4, evidence: "5 years TypeScript", supportedByText: true },
        { criterionId: FIXTURE_CRITERION_DESIGN_ID, criterionName: "System design", score: 3, evidence: "Mentions APIs", supportedByText: true },
      ],
      alerts: [],
    },
  });
  return { insights, insight };
}

function deps(over: Partial<HandleChatTurnDeps> = {}) {
  const submitEvaluation = vi.fn<AtsEvaluationWriter["submitEvaluation"]>(async () => ({
    ok: true,
    evaluationId: EVALUATION_ID,
  }));
  const llm: SimpleLlmResponder = {
    answer: vi.fn(async () => "resposta livre"),
    answerJobQueue: vi.fn(async () => "fila"),
  };
  const readers = {
    getApplication: async () => fixtureApplicationDetail(),
  } as unknown as AtsSelectionReaders;
  const value: HandleChatTurnDeps = {
    readers,
    llm,
    jobApplicationListLimit: 50,
    insights: null,
    graph: null,
    evaluationWriter: { submitEvaluation },
    ...over,
  };
  return { value, submitEvaluation, llm };
}

const request = (message: string, draft?: ReturnType<typeof draftFor>) => ({
  jobId: FIXTURE_JOB_ID,
  applicationId: FIXTURE_APPLICATION_ID,
  delegatedRecruiterId: FIXTURE_RECRUITER_ID,
  message,
  ...(draft !== undefined ? { draft } : {}),
});

describe("confirmar pelo chat", () => {
  it("mostra o que será gravado e não grava pela frase", async () => {
    const { insights, insight } = await seed();
    const d = deps({ insights });

    const result = await handleChatTurn(request("aceito, pode salvar", draftFor(insight.id)), d.value);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.card).toEqual({
      kind: "confirm_question",
      insightId: insight.id,
      applicationId: FIXTURE_APPLICATION_ID,
      assistantMessage: "Gravar esta avaliação oficial no ATS, com as notas que estão no cartão?",
      summary: {
        recommendation: "yes",
        responses: [
          { criterionName: "TypeScript", score: 4 },
          { criterionName: "System design", score: 3 },
        ],
      },
    });
    expect(result.value.route).toEqual({ intent: "confirm", source: "pattern" });
    expect(d.submitEvaluation).not.toHaveBeenCalled();
    expect(d.llm.answer).not.toHaveBeenCalled();
  });

  it("o “sim” à pergunta grava pelo mesmo caminho do botão, com o rascunho editado", async () => {
    const { insights, insight } = await seed();
    const d = deps({ insights });

    const result = await handleChatTurn(
      { ...request("sim", draftFor(insight.id)), awaitingConfirmation: true },
      d.value,
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.card).toEqual({
      kind: "confirmation",
      insightId: insight.id,
      applicationId: FIXTURE_APPLICATION_ID,
      evaluationId: EVALUATION_ID,
      assistantMessage: null,
    });
    expect(d.submitEvaluation).toHaveBeenCalledOnce();
    expect(d.submitEvaluation).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: expect.stringMatching(new RegExp(`^confirm-insight:${insight.id}:`)),
        responses: expect.arrayContaining([expect.objectContaining({ evidence: "Edited evidence" })]),
      }),
    );
    expect((await insights.getById(insight.id))?.status).toBe("confirmado");
  });

  it("hesitação depois da pergunta não grava", async () => {
    const { insights, insight } = await seed();
    const d = deps({ insights });

    const result = await handleChatTurn(
      { ...request("pode esperar", draftFor(insight.id)), awaitingConfirmation: true },
      d.value,
    );

    expect(result.ok).toBe(true);
    expect(d.submitEvaluation).not.toHaveBeenCalled();
  });

  it("sem sugestão aberta, recusa e não grava nada", async () => {
    const { insights } = await seed();
    const d = deps({ insights });

    const result = await handleChatTurn(request("aceito"), d.value);

    expect(result).toMatchObject({ ok: false, error: { status: 409, code: "no_open_suggestion" } });
    expect(d.submitEvaluation).not.toHaveBeenCalled();
  });

  it("recusa rascunho de outra inscrição", async () => {
    const { insights, insight } = await seed(OTHER_APPLICATION_ID);
    const d = deps({ insights });

    const result = await handleChatTurn(request("pode salvar", draftFor(insight.id)), d.value);

    expect(result).toMatchObject({ ok: false, error: { status: 400, code: "insight_scope_mismatch" } });
    expect(d.submitEvaluation).not.toHaveBeenCalled();
  });

  it("com negação, não grava e segue como pergunta livre", async () => {
    const { insights, insight } = await seed();
    const d = deps({ insights });

    const result = await handleChatTurn(request("não salve ainda", draftFor(insight.id)), d.value);

    expect(result.ok).toBe(true);
    expect(d.submitEvaluation).not.toHaveBeenCalled();
    expect(d.llm.answer).toHaveBeenCalledOnce();
  });
});

describe("confirmar lido pelo modelo", () => {
  const classifier = (intent: "confirm" | "free") => ({ classify: vi.fn(async () => intent) });

  it("pergunta antes de gravar e grava só depois do “sim”", async () => {
    const { insights, insight } = await seed();
    const d = deps({ insights, intentClassifier: classifier("confirm") });

    const asked = await handleChatTurn(request("manda ver, grava aí", draftFor(insight.id)), d.value);

    expect(asked.ok).toBe(true);
    if (!asked.ok) return;
    expect(asked.value.card).toMatchObject({ kind: "confirm_question", insightId: insight.id });
    expect(asked.value.route).toEqual({ intent: "confirm", source: "llm" });
    expect(d.submitEvaluation).not.toHaveBeenCalled();

    const confirmed = await handleChatTurn(
      { ...request("sim", draftFor(insight.id)), awaitingConfirmation: true },
      d.value,
    );

    expect(confirmed).toMatchObject({ ok: true, value: { card: { kind: "confirmation" } } });
    expect(d.submitEvaluation).toHaveBeenCalledOnce();
  });

  it("sem sugestão aberta, recusa antes de perguntar", async () => {
    const { insights } = await seed();
    const d = deps({ insights, intentClassifier: classifier("confirm") });

    const result = await handleChatTurn(request("manda ver"), d.value);

    expect(result).toMatchObject({ ok: false, error: { code: "no_open_suggestion" } });
  });
});

describe("parseChatTurnBody com rascunho", () => {
  it("aceita awaitingConfirmation booleano e recusa outro tipo", () => {
    expect(parseChatTurnBody({ ...request("sim"), awaitingConfirmation: true })).toMatchObject({
      ok: true,
      value: { awaitingConfirmation: true },
    });
    expect(parseChatTurnBody({ ...request("sim"), awaitingConfirmation: "sim" })).toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
  });

  it("aceita um rascunho válido", () => {
    const parsed = parseChatTurnBody(request("aceito", draftFor("90000000-0000-4000-8000-000000000001")));
    expect(parsed.ok).toBe(true);
  });

  it("recusa rascunho malformado", () => {
    const parsed = parseChatTurnBody({ ...request("aceito"), draft: { insightId: "x" } });
    expect(parsed).toMatchObject({ ok: false, error: { status: 400, code: "invalid_input" } });
  });
});
