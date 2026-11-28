import { describe, expect, it, vi } from "vitest";

import { AtsReaderError } from "../src/ats-reader-error.js";
import type { AtsSelectionReaders } from "../src/ats-readers.js";
import {
  handleChatTurn,
  parseChatTurnBody,
  type HandleChatTurnDeps,
} from "../src/chat-turn.js";
import { EVALUATE_CHIP_MESSAGE } from "../src/evaluate-intent.js";
import { EXPLAIN_CHIP_MESSAGE } from "../src/explain-intent.js";
import { createEvaluationGraph } from "../src/graph/evaluation-graph.js";
import type { EvaluationGraphLlm } from "../src/graph/evaluation-llm.js";
import { createMemoryInsightStore } from "../src/insights/memory-store.js";
import { LlmProviderError } from "../src/llm/llm-provider-error.js";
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
import { fixtureApplicationListItem } from "./fixtures/application-list.js";

function stubGraphLlm(): EvaluationGraphLlm {
  return {
    scoreCriteria: async () => ({
      responses: [
        {
          criterionId: FIXTURE_CRITERION_TS_ID,
          criterionName: "TypeScript",
          score: 4,
          evidence: "5 years TypeScript",
          supportedByText: true,
        },
        {
          criterionId: FIXTURE_CRITERION_DESIGN_ID,
          criterionName: "System design",
          score: 2,
          evidence: "No design evidence",
          supportedByText: false,
        },
      ],
      cost: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
    }),
    checkConsistency: async () => ({
      alerts: [
        {
          code: "unsupported_score",
          message: "System design unsupported",
          criterionId: FIXTURE_CRITERION_DESIGN_ID,
        },
      ],
      cost: { promptTokens: 4, completionTokens: 2, totalTokens: 6 },
    }),
    consolidate: async () => ({
      recommendation: "no",
      recommendationRationale: "Há alerta de critério sem apoio no texto.",
      cost: { promptTokens: 3, completionTokens: 1, totalTokens: 4 },
    }),
  };
}

function stubReaders(application = fixtureApplicationDetail()): AtsSelectionReaders {
  return {
    listTools: async () => [],
    listApplications: async () => ({
      data: [],
      nextCursor: null,
      hasMore: false,
    }),
    getApplication: async () => application,
    getJob: async () => ({
      id: FIXTURE_JOB_ID,
      title: "Senior Backend Engineer (Platform)",
      status: "open",
      version: 2,
      hiringProcess: application.job.hiringProcess,
    }),
  };
}

const turnDeps = (overrides: {
  readers?: AtsSelectionReaders;
  llm?: SimpleLlmResponder | null;
  insights?: HandleChatTurnDeps["insights"];
  graph?: HandleChatTurnDeps["graph"];
} = {}): HandleChatTurnDeps => ({
  readers: overrides.readers ?? stubReaders(),
  llm: overrides.llm ?? null,
  jobApplicationListLimit: 50,
  insights: overrides.insights ?? null,
  graph: overrides.graph ?? null,
});

describe("parseChatTurnBody", () => {
  it("accepts job-scoped body without applicationId", () => {
    const parsed = parseChatTurnBody({
      jobId: FIXTURE_JOB_ID,
      delegatedRecruiterId: FIXTURE_RECRUITER_ID,
      message: "Quantos inscritos?",
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.applicationId).toBeUndefined();
    }
  });
});

describe("handleChatTurn", () => {
  it("loads one application via MCP and returns a structured card", async () => {
    const getApplication = vi.fn(async () => fixtureApplicationDetail());
    const getJob = vi.fn();

    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: "Qual a etapa atual?",
      },
      turnDeps({ readers: { ...stubReaders(), getApplication, getJob } }),
    );

    expect(getApplication).toHaveBeenCalledWith({
      applicationId: FIXTURE_APPLICATION_ID,
      delegatedRecruiterId: FIXTURE_RECRUITER_ID,
    });
    expect(getJob).not.toHaveBeenCalled();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.card.kind).toBe("application_context");
    if (result.value.card.kind !== "application_context") {
      return;
    }
    expect(result.value.card.stage).toEqual({
      id: expect.any(String),
      name: "Screening",
    });
    expect(result.value.card.assistantMessage).toBeNull();
    expect(result.value.llm.enabled).toBe(false);
  });

  it("rejects when application.jobId does not match scoped jobId", async () => {
    const result = await handleChatTurn(
      {
        jobId: "99999999-9999-4999-8999-999999999999",
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: "Oi",
      },
      turnDeps(),
    );

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.error).toMatchObject({
      status: 400,
      code: "application_scope_mismatch",
    });
    expect(result.error.detail).toContain("does not belong");
  });

  it("maps MCP rejection to 404", async () => {
    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: "Oi",
      },
      turnDeps({
        readers: {
          ...stubReaders(),
          getApplication: async () => {
            throw new AtsReaderError("getApplication", "application_not_found");
          },
        },
      }),
    );

    expect(result).toEqual({
      ok: false,
      error: {
        status: 404,
        code: "application_not_found",
        detail: expect.stringContaining("application_not_found"),
      },
    });
  });

  it("fills assistantMessage when LLM is configured", async () => {
    const llm: SimpleLlmResponder = {
      answer: vi.fn(async () => "A candidata está na etapa Screening."),
      answerJobQueue: vi.fn(async () => "Não deveria chamar fila."),
    };

    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: "Qual a etapa atual?",
      },
      turnDeps({ llm }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.llm.enabled).toBe(true);
    expect(result.value.card.assistantMessage).toBe(
      "A candidata está na etapa Screening.",
    );
    expect(llm.answer).toHaveBeenCalledWith({
      message: "Qual a etapa atual?",
      applicationContext: expect.stringContaining("Screening"),
    });
    expect(llm.answer).toHaveBeenCalledWith({
      message: "Qual a etapa atual?",
      applicationContext: expect.not.stringContaining("Jane"),
    });
  });

  it("returns the MCP card when LLM fails", async () => {
    const llm: SimpleLlmResponder = {
      answer: vi.fn(async () => {
        throw new LlmProviderError("model not found");
      }),
      answerJobQueue: vi.fn(async () => "Não deveria chamar fila."),
    };

    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: "Qual a etapa atual?",
      },
      turnDeps({ llm }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.card.kind).toBe("application_context");
    expect(result.value.card.assistantMessage).toBeNull();
    expect(result.value.llm).toMatchObject({
      enabled: true,
      warning: {
        code: "llm_provider_failed",
        detail: "model not found",
      },
    });
  });

  it("loads job queue via MCP and returns application_list card", async () => {
    const listApplications = vi.fn(async () => ({
      data: [fixtureApplicationListItem()],
      nextCursor: "cursor-2",
      hasMore: true,
    }));
    const getJob = vi.fn(async () => ({
      id: FIXTURE_JOB_ID,
      title: "Senior Backend Engineer (Platform)",
      status: "open",
      version: 2,
      hiringProcess: { stages: [] },
    }));
    const getApplication = vi.fn();

    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: "Quantos inscritos?",
      },
      turnDeps({
        readers: { ...stubReaders(), listApplications, getJob, getApplication },
      }),
    );

    expect(getJob).toHaveBeenCalled();
    expect(listApplications).toHaveBeenCalledWith({
      jobId: FIXTURE_JOB_ID,
      delegatedRecruiterId: FIXTURE_RECRUITER_ID,
      limit: 50,
    });
    expect(getApplication).not.toHaveBeenCalled();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.card.kind).toBe("application_list");
    if (result.value.card.kind !== "application_list") {
      return;
    }
    expect(result.value.card.list.caption).toBe(
      "Mostrando 1 inscrito (há mais na fila)",
    );
    expect(result.value.card.list.rows[0]?.candidateName).toBe("Jane Doe");
  });

  it("rejects deep per-person questions without applicationId", async () => {
    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: "Qual o currículo desta pessoa?",
      },
      turnDeps(),
    );

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.error).toMatchObject({
      status: 400,
      code: "application_scope_required",
    });
  });

  it("fills assistantMessage for job-scoped turns using queue metadata only", async () => {
    const llm: SimpleLlmResponder = {
      answer: vi.fn(async () => "Não deveria chamar inscrição."),
      answerJobQueue: vi.fn(async () => "Pessoa 1 está na etapa Screening."),
    };

    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: "Quem está em Screening?",
      },
      turnDeps({
        readers: {
          ...stubReaders(),
          listApplications: async () => ({
            data: [fixtureApplicationListItem()],
            nextCursor: null,
            hasMore: false,
          }),
        },
        llm,
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(llm.answerJobQueue).toHaveBeenCalledWith({
      message: "Quem está em Screening?",
      jobQueueContext: expect.stringContaining("Pessoa 1"),
    });
    expect(llm.answerJobQueue).toHaveBeenCalledWith({
      message: "Quem está em Screening?",
      jobQueueContext: expect.not.stringContaining("Jane Doe"),
    });
    expect(result.value.card.assistantMessage).toBe("Jane Doe está na etapa Screening.");
  });

  it("runs LangGraph on Avaliar and returns a pronto insight card with cost", async () => {
    const insights = createMemoryInsightStore();
    const graph = createEvaluationGraph({ llm: stubGraphLlm() });
    const graphRun = vi.spyOn(graph, "run");

    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: EVALUATE_CHIP_MESSAGE,
      },
      turnDeps({ insights, graph }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(graphRun).toHaveBeenCalledOnce();
    expect(result.value.card.kind).toBe("evaluation_insight");
    if (result.value.card.kind !== "evaluation_insight") {
      return;
    }
    expect(result.value.card.insight.status).toBe("pronto");
    expect(result.value.card.insight.suggestedEvaluation?.responses[0]?.score).toBe(
      4,
    );
    expect(result.value.card.insight.cost?.totalTokens).toBe(25);

    const stored = await insights.get({
      applicationId: FIXTURE_APPLICATION_ID,
      stageId: FIXTURE_STAGE_SCREENING_ID,
      criteriaVersion: 2,
    });
    expect(stored?.status).toBe("pronto");
  });

  it("reuses a valid pronto insight without re-running the graph", async () => {
    const insights = createMemoryInsightStore();
    const graph = createEvaluationGraph({ llm: stubGraphLlm() });
    const graphRun = vi.spyOn(graph, "run");

    await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: EVALUATE_CHIP_MESSAGE,
      },
      turnDeps({ insights, graph }),
    );
    graphRun.mockClear();

    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: "avaliar esta inscrição",
      },
      turnDeps({ insights, graph }),
    );

    expect(graphRun).not.toHaveBeenCalled();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.card.kind).toBe("evaluation_insight");
    if (result.value.card.kind !== "evaluation_insight") {
      return;
    }
    expect(result.value.card.insight.status).toBe("pronto");
    expect(result.value.card.assistantMessage).toContain("Reutilizando");
  });

  it("re-runs the graph when the pronto insight came from another redaction version", async () => {
    const insights = createMemoryInsightStore();
    const graph = createEvaluationGraph({ llm: stubGraphLlm() });
    const graphRun = vi.spyOn(graph, "run");
    await insights.upsert({
      jobId: FIXTURE_JOB_ID,
      applicationId: FIXTURE_APPLICATION_ID,
      stageId: FIXTURE_STAGE_SCREENING_ID,
      criteriaVersion: 2,
      status: "pronto",
      suggestedEvaluation: {
        recommendation: "yes",
        recommendationRationale: "Gerada sob outra redação.",
        responses: [],
        alerts: [],
      },
      redactionVersion: "redact-ptbr-v0",
    });

    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: EVALUATE_CHIP_MESSAGE,
      },
      turnDeps({ insights, graph }),
    );

    expect(graphRun).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(true);
    if (!result.ok || result.value.card.kind !== "evaluation_insight") {
      return;
    }
    expect(result.value.card.assistantMessage).not.toContain("Reutilizando");
    const stored = await insights.get({
      applicationId: FIXTURE_APPLICATION_ID,
      stageId: FIXTURE_STAGE_SCREENING_ID,
      criteriaVersion: 2,
    });
    expect(stored?.redactionVersion).toBe(graph.redactionVersion);
  });

  it("answers the stage rule, not 'use Avaliar', when asked to explain outside screening", async () => {
    const interviewStageId = "30000000-0000-4000-8000-000000000002";
    const moved = fixtureApplicationDetail({ currentStageId: interviewStageId });
    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: EXPLAIN_CHIP_MESSAGE,
      },
      turnDeps({
        insights: createMemoryInsightStore(),
        readers: { ...stubReaders(moved), getApplication: async () => moved },
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("stage_not_screening");
    }
  });

  it("refuses Avaliar outside the screening stage, keeping the screening suggestion", async () => {
    const insights = createMemoryInsightStore();
    const graph = createEvaluationGraph({ llm: stubGraphLlm() });
    const interviewStageId = "30000000-0000-4000-8000-000000000002";

    await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: EVALUATE_CHIP_MESSAGE,
      },
      turnDeps({ insights, graph }),
    );

    const moved = fixtureApplicationDetail({
      currentStageId: interviewStageId,
      job: {
        ...fixtureApplicationDetail().job,
        evaluationRubric: {
          stages: [
            {
              stageId: interviewStageId,
              criteria: fixtureApplicationDetail().job.evaluationRubric!.stages[0]!
                .criteria,
            },
          ],
        },
      },
    });

    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: EVALUATE_CHIP_MESSAGE,
      },
      turnDeps({
        insights,
        graph,
        readers: { ...stubReaders(moved), getApplication: async () => moved },
      }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("stage_not_screening");
    }
    expect(
      await insights.get({
        applicationId: FIXTURE_APPLICATION_ID,
        stageId: interviewStageId,
        criteriaVersion: 2,
      }),
    ).toBeNull();
  });

  it("persists falha and returns an insight card when LangGraph fails", async () => {
    const insights = createMemoryInsightStore();
    const llm = stubGraphLlm();
    llm.scoreCriteria = async () => {
      throw new LlmProviderError("model timed out");
    };
    const graph = createEvaluationGraph({ llm });

    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: EVALUATE_CHIP_MESSAGE,
      },
      turnDeps({ insights, graph }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.card.kind).toBe("evaluation_insight");
    if (result.value.card.kind !== "evaluation_insight") {
      return;
    }
    expect(result.value.card.insight.status).toBe("falha");
    expect(result.value.card.insight.errorDetail).toContain("timed out");
    expect(result.value.card.assistantMessage).toMatch(/tentar de novo/i);

    const stored = await insights.get({
      applicationId: FIXTURE_APPLICATION_ID,
      stageId: FIXTURE_STAGE_SCREENING_ID,
      criteriaVersion: 2,
    });
    expect(stored).toMatchObject({
      status: "falha",
      errorDetail: expect.stringContaining("timed out"),
    });
  });

  it("retries Avaliar after falha and can reach pronto", async () => {
    const insights = createMemoryInsightStore();
    const llm = stubGraphLlm();
    let attempts = 0;
    const originalScore = llm.scoreCriteria.bind(llm);
    llm.scoreCriteria = async (input) => {
      attempts += 1;
      if (attempts === 1) {
        throw new LlmProviderError("transient failure");
      }
      return originalScore(input);
    };
    const graph = createEvaluationGraph({ llm });

    const failed = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: EVALUATE_CHIP_MESSAGE,
      },
      turnDeps({ insights, graph }),
    );
    expect(failed.ok).toBe(true);
    if (failed.ok && failed.value.card.kind === "evaluation_insight") {
      expect(failed.value.card.insight.status).toBe("falha");
    }

    const retried = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: EVALUATE_CHIP_MESSAGE,
      },
      turnDeps({ insights, graph }),
    );

    expect(retried.ok).toBe(true);
    if (!retried.ok) {
      return;
    }
    expect(retried.value.card.kind).toBe("evaluation_insight");
    if (retried.value.card.kind !== "evaluation_insight") {
      return;
    }
    expect(retried.value.card.insight.status).toBe("pronto");
    expect(attempts).toBe(2);
  });

  it("explains a pronto insight without writing to ATS or re-running the graph", async () => {
    const insights = createMemoryInsightStore();
    const graph = createEvaluationGraph({ llm: stubGraphLlm() });
    const graphRun = vi.spyOn(graph, "run");

    await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: EVALUATE_CHIP_MESSAGE,
      },
      turnDeps({ insights, graph }),
    );
    graphRun.mockClear();

    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: EXPLAIN_CHIP_MESSAGE,
      },
      turnDeps({ insights, graph }),
    );

    expect(graphRun).not.toHaveBeenCalled();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.card.kind).toBe("evaluation_insight");
    if (result.value.card.kind !== "evaluation_insight") {
      return;
    }
    expect(result.value.card.insight.status).toBe("pronto");
    expect(result.value.card.assistantMessage).toContain(
      "Há alerta de critério sem apoio no texto.",
    );
    expect(result.value.card.assistantMessage).toMatch(/ainda não|não oficial|confirma/i);
  });

  it("refuses Explicar when there is no pronto insight", async () => {
    const insights = createMemoryInsightStore();
    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: EXPLAIN_CHIP_MESSAGE,
      },
      turnDeps({ insights }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.error).toMatchObject({
      status: 400,
      code: "explain_insight_not_ready",
    });
  });

  it("enriches application_list insight column from store and answers NL about ready insights", async () => {
    const insights = createMemoryInsightStore();
    await insights.upsert({
      jobId: FIXTURE_JOB_ID,
      applicationId: FIXTURE_APPLICATION_ID,
      stageId: FIXTURE_STAGE_SCREENING_ID,
      criteriaVersion: 2,
      status: "pronto",
      suggestedEvaluation: {
        recommendation: "yes",
        recommendationRationale: "Alinhamento técnico.",
        responses: [],
        alerts: [],
      },
    });

    const llm: SimpleLlmResponder = {
      answer: vi.fn(async () => "Não deveria chamar inscrição."),
      answerJobQueue: vi.fn(async () => "Jane Doe já tem insight Sim."),
    };

    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: "Quem já tem insight pronto?",
      },
      turnDeps({
        insights,
        llm,
        readers: {
          ...stubReaders(),
          listApplications: async () => ({
            data: [fixtureApplicationListItem()],
            nextCursor: null,
            hasMore: false,
          }),
        },
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.card.kind).toBe("application_list");
    if (result.value.card.kind !== "application_list") {
      return;
    }
    expect(result.value.card.list.rows[0]?.insight).toBe("Sim");
    expect(llm.answerJobQueue).toHaveBeenCalledWith({
      message: "Quem já tem insight pronto?",
      jobQueueContext: expect.stringMatching(
        /"insight": "Sim"[\s\S]*"recommendationRationale": "Alinhamento técnico\."/,
      ),
    });
  });

  it("omits stale-stage insights and skips rationales on plain queue questions", async () => {
    const insights = createMemoryInsightStore();
    const interviewStageId = "30000000-0000-4000-8000-000000000002";
    await insights.upsert({
      jobId: FIXTURE_JOB_ID,
      applicationId: FIXTURE_APPLICATION_ID,
      stageId: FIXTURE_STAGE_SCREENING_ID,
      criteriaVersion: 2,
      status: "pronto",
      suggestedEvaluation: {
        recommendation: "yes",
        recommendationRationale: "Não deveria aparecer após mudança de etapa.",
        responses: [],
        alerts: [],
      },
    });

    const llm: SimpleLlmResponder = {
      answer: vi.fn(async () => "Não deveria chamar inscrição."),
      answerJobQueue: vi.fn(async () => "Há 1 inscrito."),
    };

    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: "Quantos inscritos?",
      },
      turnDeps({
        insights,
        llm,
        readers: {
          ...stubReaders(),
          listApplications: async () => ({
            data: [
              fixtureApplicationListItem({
                currentStageId: interviewStageId,
                currentStageName: "Interview",
              }),
            ],
            nextCursor: null,
            hasMore: false,
          }),
        },
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok || result.value.card.kind !== "application_list") {
      return;
    }
    expect(result.value.card.list.rows[0]?.insight).toBeNull();
    expect(result.value.card.list.rows[0]?.insightRationale).toBeNull();
    expect(llm.answerJobQueue).toHaveBeenCalledWith({
      message: "Quantos inscritos?",
      jobQueueContext: expect.not.stringContaining("recommendationRationale"),
    });
  });

  it("refuses overly broad bulk analysis without writing", async () => {
    const listApplications = vi.fn();
    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: "Avaliar todos os inscritos",
      },
      turnDeps({
        readers: { ...stubReaders(), listApplications },
      }),
    );

    expect(listApplications).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.error).toMatchObject({
      status: 400,
      code: "scope_too_broad",
    });
  });
});

describe("insight reuse across model configuration (ticket 30)", () => {
  it("re-runs the graph when the pronto insight came from another model setup", async () => {
    const insights = createMemoryInsightStore();
    const graph = createEvaluationGraph({ llm: { ...stubGraphLlm(), configKey: "modelo-a|t=0" } });
    const graphRun = vi.spyOn(graph, "run");
    await insights.upsert({
      jobId: FIXTURE_JOB_ID,
      applicationId: FIXTURE_APPLICATION_ID,
      stageId: FIXTURE_STAGE_SCREENING_ID,
      criteriaVersion: 2,
      status: "pronto",
      suggestedEvaluation: {
        recommendation: "yes",
        recommendationRationale: "Gerada por outro modelo.",
        responses: [],
        alerts: [],
      },
      redactionVersion: graph.redactionVersion,
      configKey: "modelo-b|t=0",
    });

    await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: EVALUATE_CHIP_MESSAGE,
      },
      turnDeps({ insights, graph }),
    );

    expect(graphRun).toHaveBeenCalledTimes(1);
    const stored = await insights.get({
      applicationId: FIXTURE_APPLICATION_ID,
      stageId: FIXTURE_STAGE_SCREENING_ID,
      criteriaVersion: 2,
    });
    expect(stored?.configKey).toBe("modelo-a|t=0");
  });
});
