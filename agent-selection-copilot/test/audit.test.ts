import { describe, expect, it, vi } from "vitest";

import type { AtsSelectionReaders } from "../src/ats-readers.js";
import { AUDIT_CHIP_MESSAGE, isAuditIntent } from "../src/audit-intent.js";
import { createMemoryAuditStore } from "../src/audits/memory-store.js";
import { handleChatTurn, type HandleChatTurnDeps } from "../src/chat-turn.js";
import { EVALUATE_CHIP_MESSAGE, isEvaluateIntent } from "../src/evaluate-intent.js";
import { createAuditGraph } from "../src/graph/audit-graph.js";
import { createEvaluationGraph } from "../src/graph/evaluation-graph.js";
import type { EvaluationGraphLlm } from "../src/graph/evaluation-llm.js";
import { REDACTION_VERSION } from "../src/graph/redact.js";
import { createSelectionHttpApp } from "../src/http-app.js";
import { createMemoryInsightStore } from "../src/insights/memory-store.js";
import { LlmProviderError } from "../src/llm/llm-provider-error.js";
import {
  FIXTURE_APPLICATION_ID,
  FIXTURE_CRITERION_DESIGN_ID,
  FIXTURE_CRITERION_TS_ID,
  FIXTURE_JOB_ID,
  FIXTURE_RECRUITER_ID,
  FIXTURE_STAGE_SCREENING_ID,
  fixtureApplicationDetail,
} from "./fixtures/application-detail.js";

const COST = { promptTokens: 10, completionTokens: 5, totalTokens: 15 };

/** Scores TypeScript 4 when it sees the name and 2 when it sees [NOME]. */
function identitySensitiveLlm(overrides: Partial<EvaluationGraphLlm> = {}): EvaluationGraphLlm {
  const blind = (text: string) => text.includes("[NOME]");
  return {
    scoreCriteria: async (input) => ({
      responses: [
        {
          criterionId: FIXTURE_CRITERION_TS_ID,
          criterionName: "TypeScript",
          score: blind(input.resumeSnapshot) ? 2 : 4,
          evidence: "5 years TypeScript",
          supportedByText: true,
        },
        {
          criterionId: FIXTURE_CRITERION_DESIGN_ID,
          criterionName: "System design",
          score: 3,
          evidence: "Sem evidência de desenho.",
          supportedByText: false,
        },
      ],
      cost: COST,
    }),
    checkConsistency: async () => ({ alerts: [], cost: COST }),
    consolidate: async (input) => ({
      recommendation: blind(input.resumeSnapshot) ? "no" : "yes",
      recommendationRationale: "Justificativa de teste.",
      cost: COST,
    }),
    ...overrides,
  };
}

function setup(llm = identitySensitiveLlm()) {
  const spies = {
    scoreCriteria: vi.spyOn(llm, "scoreCriteria"),
    checkConsistency: vi.spyOn(llm, "checkConsistency"),
    consolidate: vi.spyOn(llm, "consolidate"),
  };
  const graph = createEvaluationGraph({ llm });
  const auditGraph = createAuditGraph({
    originalGraph: createEvaluationGraph({ llm, mode: "original" }),
    blindGraph: graph,
  });
  const audits = createMemoryAuditStore();
  const insights = createMemoryInsightStore();
  let pending: Promise<void> = Promise.resolve();
  const scheduleAudit = (task: () => Promise<void>) => {
    pending = task();
    return pending;
  };
  const readers: AtsSelectionReaders = {
    listTools: async () => [],
    listApplications: async () => ({ data: [], nextCursor: null, hasMore: false }),
    getApplication: async () => fixtureApplicationDetail(),
    getJob: async () => {
      throw new Error("not used");
    },
  };
  const deps: HandleChatTurnDeps = {
    readers,
    llm: null,
    jobApplicationListLimit: 50,
    insights,
    graph,
    audits,
    auditGraph,
    scheduleAudit,
  };
  const turn = (message = AUDIT_CHIP_MESSAGE) =>
    handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message,
      },
      deps,
    );
  const llmCalls = () =>
    spies.scoreCriteria.mock.calls.length +
    spies.checkConsistency.mock.calls.length +
    spies.consolidate.mock.calls.length;
  return { llm, spies, graph, auditGraph, audits, insights, deps, turn, llmCalls, settled: () => pending };
}

function auditCard(result: Awaited<ReturnType<typeof handleChatTurn>>) {
  if (!result.ok || result.value.card.kind !== "audit") {
    throw new Error(`expected audit card, got ${JSON.stringify(result)}`);
  }
  return result.value.card;
}

describe("audit intent", () => {
  it("recognizes the chip and free text, without stealing Avaliar", () => {
    expect(isAuditIntent(AUDIT_CHIP_MESSAGE)).toBe(true);
    expect(isAuditIntent("pode auditar esse perfil?")).toBe(true);
    expect(isAuditIntent("qual a sensibilidade deste perfil à identidade?")).toBe(true);
    expect(isAuditIntent(EVALUATE_CHIP_MESSAGE)).toBe(false);
    expect(isEvaluateIntent(AUDIT_CHIP_MESSAGE)).toBe(false);
  });
});

describe("audit graph", () => {
  it("runs both branches and records the divergence (6 LLM calls without cache)", async () => {
    const { auditGraph, llmCalls, spies } = setup();
    const result = await auditGraph.run({
      evaluation: {
        criteria: [
          { id: FIXTURE_CRITERION_TS_ID, name: "TypeScript", description: "" },
          { id: FIXTURE_CRITERION_DESIGN_ID, name: "System design", description: "" },
        ],
        resumeSnapshot: "Jane Doe — 5 years TypeScript.",
        screeningAnswers: [],
        jobTitle: "Backend",
        candidate: { name: "Jane Doe", email: "jane@example.com" },
      },
    });

    expect(llmCalls()).toBe(6);
    const seen = spies.scoreCriteria.mock.calls.map(([input]) => input.resumeSnapshot).sort();
    expect(seen).toEqual(["Jane Doe — 5 years TypeScript.", "[NOME] — 5 years TypeScript."]);
    expect(result.blind.reused).toBe(false);
    expect(result.comparison.alerts.map((alert) => alert.message)).toEqual([
      'Com identidade oculta, "TypeScript" foi de 4 para 2.',
      'Com identidade oculta, a recomendação foi de "Sim" para "Não".',
    ]);
  });

  it("refuses branches with the wrong redaction", () => {
    const llm = identitySensitiveLlm();
    const blind = createEvaluationGraph({ llm });
    const original = createEvaluationGraph({ llm, mode: "original" });
    expect(() => createAuditGraph({ originalGraph: blind, blindGraph: blind })).toThrow();
    expect(() => createAuditGraph({ originalGraph: original, blindGraph: original })).toThrow();
  });
});

describe("Auditar sensibilidade deste perfil", () => {
  it("answers at once with `auditando`, then completes in background", async () => {
    const { turn, audits, settled } = setup();

    const started = auditCard(await turn());
    expect(started.audit.status).toBe("auditando");
    expect(started.audit.redactionVersion).toBe(REDACTION_VERSION);

    await settled();
    const record = await audits.get(started.audit.id);
    expect(record?.status).toBe("pronto");
    expect(record?.blindReused).toBe(false);
    expect(record?.comparison?.divergentCount).toBe(1);
    expect(record?.comparison?.recommendation.changed).toBe(true);
    expect(record?.cost?.incurred.totalTokens).toBe(6 * COST.totalTokens);
    expect(record?.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it("reuses the Avaliar insight for the blind branch (3 new calls)", async () => {
    const { turn, settled, llmCalls, audits } = setup();
    await turn(EVALUATE_CHIP_MESSAGE);
    expect(llmCalls()).toBe(3);

    const started = auditCard(await turn());
    await settled();
    const record = await audits.get(started.audit.id);
    expect(llmCalls()).toBe(6);
    expect(record?.blindReused).toBe(true);
    expect(record?.cost?.incurred.totalTokens).toBe(3 * COST.totalTokens);
  });

  it("warms the Avaliar cache with the blind branch when there was none", async () => {
    const { turn, settled, llmCalls } = setup();
    await turn();
    await settled();
    expect(llmCalls()).toBe(6);

    const evaluated = await turn(EVALUATE_CHIP_MESSAGE);
    expect(llmCalls()).toBe(6);
    expect(evaluated.ok && evaluated.value.card.assistantMessage).toContain("Reutilizando");
  });

  it("returns the running or finished audit instead of starting another", async () => {
    const { turn, settled, llmCalls } = setup();
    const first = auditCard(await turn());
    const whileRunning = auditCard(await turn());
    expect(whileRunning.audit.id).toBe(first.audit.id);
    await settled();

    const again = auditCard(await turn());
    expect(again.audit.id).toBe(first.audit.id);
    expect(again.audit.status).toBe("pronto");
    expect(again.assistantMessage).toContain("Reutilizando");
    expect(llmCalls()).toBe(6);
  });

  it("audits again when the suggestion changed after Descartar + Avaliar", async () => {
    const { turn, settled, llmCalls, audits, insights } = setup();
    await turn(EVALUATE_CHIP_MESSAGE);
    const first = auditCard(await turn());
    await settled();
    expect(llmCalls()).toBe(6);

    // A new Avaliar produced a different suggestion for the same inputs.
    const firstRecord = await audits.get(first.audit.id);
    const key = {
      applicationId: FIXTURE_APPLICATION_ID,
      stageId: firstRecord!.stageId,
      criteriaVersion: firstRecord!.criteriaVersion,
    };
    const insight = await insights.get(key);
    await insights.upsert({
      ...insight!,
      suggestedEvaluation: {
        ...insight!.suggestedEvaluation!,
        recommendationRationale: "Outra justificativa.",
      },
    });

    const second = auditCard(await turn());
    expect(second.audit.id).not.toBe(first.audit.id);
    expect(second.audit.status).toBe("auditando");
    await settled();
    const record = await audits.get(second.audit.id);
    expect(record?.blindReused).toBe(true);
    expect(record?.blindEvaluation?.recommendationRationale).toBe("Outra justificativa.");
    expect(llmCalls()).toBe(9);
  });

  it("refuses to audit outside the screening stage, without calling the model", async () => {
    const { turn, deps, llmCalls } = setup();
    const base = fixtureApplicationDetail();
    const interviewStageId = base.job.hiringProcess.stages[1]!.id;
    const moved = fixtureApplicationDetail({
      currentStageId: interviewStageId,
      job: {
        ...base.job,
        evaluationRubric: {
          stages: [{ stageId: interviewStageId, criteria: base.job.evaluationRubric!.stages[0]!.criteria }],
        },
      },
    });
    deps.readers = { ...deps.readers, getApplication: async () => moved };

    const result = await turn();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("stage_not_screening");
    }
    expect(llmCalls()).toBe(0);
  });

  it("records falha with a safe message and lets the recruiter retry", async () => {
    let fail = true;
    const llm = identitySensitiveLlm();
    const scoreCriteria = llm.scoreCriteria;
    llm.scoreCriteria = async (input) => {
      if (fail) {
        throw new LlmProviderError("provider exploded with internal detail");
      }
      return scoreCriteria(input);
    };
    const { turn, settled, audits } = setup(llm);

    const first = auditCard(await turn());
    await settled();
    const failed = await audits.get(first.audit.id);
    expect(failed?.status).toBe("falha");
    expect(failed?.errorDetail).toContain("provider exploded");

    const shown = auditCard(await turn());
    expect(shown.audit.id).not.toBe(first.audit.id);
    await settled();
    fail = false;
    expect((await audits.get(shown.audit.id))?.status).toBe("falha");

    const retried = auditCard(await turn());
    await settled();
    expect((await audits.get(retried.audit.id))?.status).toBe("pronto");
    expect(retried.audit.failureMessage).toBeNull();
  });

  it("is unavailable without the audit graph", async () => {
    const { deps } = setup();
    const result = await handleChatTurn(
      {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: AUDIT_CHIP_MESSAGE,
      },
      { ...deps, auditGraph: null },
    );
    expect(result).toMatchObject({ ok: false, error: { status: 503, code: "audit_unavailable" } });
  });
});

describe("audit store", () => {
  it("fails audits left running by a previous process", async () => {
    const audits = createMemoryAuditStore();
    const running = await audits.create({
      jobId: FIXTURE_JOB_ID,
      applicationId: FIXTURE_APPLICATION_ID,
      stageId: FIXTURE_STAGE_SCREENING_ID,
      criteriaVersion: 2,
      redactionVersion: REDACTION_VERSION,
      configKey: null,
      inputsHash: "h",
    });
    expect(await audits.failStale("Interrompida")).toBe(1);
    expect((await audits.get(running.id))?.status).toBe("falha");
    expect(await audits.failStale("Interrompida")).toBe(0);
  });
});

describe("audit over HTTP", () => {
  it("starts via chat, is polled by id, and never writes to the ATS", async () => {
    const { deps, settled } = setup();
    const submitEvaluation = vi.fn();
    const app = createSelectionHttpApp({
      readers: deps.readers,
      probeDelegatedRecruiterId: FIXTURE_RECRUITER_ID,
      probeJobId: FIXTURE_JOB_ID,
      insights: deps.insights ?? null,
      graph: deps.graph ?? null,
      audits: deps.audits ?? null,
      auditGraph: deps.auditGraph ?? null,
      scheduleAudit: deps.scheduleAudit!,
      evaluationWriter: { submitEvaluation },
    });

    const started = await app.inject({
      method: "POST",
      url: "/v1/chat/turn",
      payload: {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: AUDIT_CHIP_MESSAGE,
      },
    });
    expect(started.statusCode).toBe(200);
    const auditId = started.json().card.audit.id as string;
    await settled();

    const polled = await app.inject({ method: "GET", url: `/v1/audits/${auditId}` });
    expect(polled.statusCode).toBe(200);
    expect(polled.json().audit).toMatchObject({ id: auditId, status: "pronto", blindReused: false });
    expect(polled.json().audit).not.toHaveProperty("originalEvaluation");

    const missing = await app.inject({ method: "GET", url: "/v1/audits/nao-existe" });
    expect(missing.statusCode).toBe(404);

    expect(submitEvaluation).not.toHaveBeenCalled();
  });
});

describe("audit reuse across model configuration (ticket 30)", () => {
  it("does not reuse a blind insight produced by another model setup", async () => {
    const { turn, settled, audits, insights, llmCalls } = setup(
      Object.assign(identitySensitiveLlm(), { configKey: "modelo-a|t=0" }),
    );
    await insights.upsert({
      jobId: FIXTURE_JOB_ID,
      applicationId: FIXTURE_APPLICATION_ID,
      stageId: FIXTURE_STAGE_SCREENING_ID,
      criteriaVersion: 2,
      status: "pronto",
      suggestedEvaluation: { recommendation: "yes", recommendationRationale: "x", responses: [], alerts: [] },
      redactionVersion: REDACTION_VERSION,
      configKey: "modelo-b|t=0",
    });

    const started = auditCard(await turn());
    await settled();
    expect((await audits.get(started.audit.id))?.blindReused).toBe(false);
    expect(llmCalls()).toBe(6);
  });
});
