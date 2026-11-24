import { describe, expect, it, vi } from "vitest";

import { startAudit } from "../src/audit-application.js";
import { createMemoryAuditStore } from "../src/audits/memory-store.js";
import { criteriaForStage } from "../src/ats-types.js";
import { evaluateApplication, graphRunInputFor } from "../src/evaluate-application.js";
import { createAuditGraph } from "../src/graph/audit-graph.js";
import { createEvaluationGraph, EVALUATION_GRAPH_VERSION } from "../src/graph/evaluation-graph.js";
import type { EvaluationGraphLlm } from "../src/graph/evaluation-llm.js";
import type { EvaluationGraphRunInput } from "../src/graph/types.js";
import { REDACTION_VERSION } from "../src/graph/redact.js";
import { createMemoryInsightStore } from "../src/insights/memory-store.js";
import {
  FIXTURE_APPLICATION_ID,
  FIXTURE_CRITERION_DESIGN_ID,
  FIXTURE_CRITERION_TS_ID,
  FIXTURE_JOB_ID,
  FIXTURE_RECRUITER_ID,
  fixtureApplicationDetail,
} from "./fixtures/application-detail.js";

const COST = { promptTokens: 10, completionTokens: 5, totalTokens: 15 };

function llm(configKey: string): EvaluationGraphLlm {
  return {
    configKey,
    scoreCriteria: async () => ({
      responses: [
        { criterionId: FIXTURE_CRITERION_TS_ID, criterionName: "TypeScript", score: 4, evidence: "TypeScript", supportedByText: true },
        { criterionId: FIXTURE_CRITERION_DESIGN_ID, criterionName: "System design", score: 3, evidence: "Sem evidência.", supportedByText: false },
      ],
      cost: COST,
    }),
    checkConsistency: async () => ({ alerts: [], cost: COST }),
    consolidate: async () => ({ recommendation: "yes", recommendationRationale: "Ok.", cost: COST }),
  };
}

const request = () => ({
  jobId: FIXTURE_JOB_ID,
  applicationId: FIXTURE_APPLICATION_ID,
  delegatedRecruiterId: FIXTURE_RECRUITER_ID,
  application: fixtureApplicationDetail(),
});

const input = (name: string, email: string, formada: string): EvaluationGraphRunInput => ({
  criteria: [{ id: "c1", name: "Backend", description: "" }],
  resumeSnapshot: `${name} — ${email}\n${formada} em Computação; 5 anos de Node.`,
  screeningAnswers: [],
  jobTitle: "Backend",
  candidate: { name, email },
});

describe("inputs hash (ticket 35)", () => {
  it("is equal for identities whose redacted text is equal, and differs in the original branch", () => {
    const blind = createEvaluationGraph({ llm: llm("k") });
    const original = createEvaluationGraph({ llm: llm("k"), mode: "original" });
    const ana = input("Ana Souza", "ana@example.com", "Formada");
    const jose = input("José Souza", "jose@example.com", "Formado");

    expect(blind.inputsHash(ana)).toBe(blind.inputsHash(jose));
    expect(original.inputsHash(ana)).not.toBe(original.inputsHash(jose));
    expect(blind.inputsHash(ana)).toMatch(/^[0-9a-f]{16}$/u);
    expect(EVALUATION_GRAPH_VERSION).toBe("graph-v1");
  });

  it("changes when the text the roles read changes", () => {
    const blind = createEvaluationGraph({ llm: llm("k") });
    const base = input("Ana Souza", "ana@example.com", "Formada");
    expect(blind.inputsHash({ ...base, resumeSnapshot: `${base.resumeSnapshot} Kafka.` })).not.toBe(
      blind.inputsHash(base),
    );
  });
});

describe("reuse key (ticket 35)", () => {
  it("re-runs Avaliar when the stored insight has another inputs hash", async () => {
    const model = llm("k");
    const score = vi.spyOn(model, "scoreCriteria");
    const insights = createMemoryInsightStore();
    const graph = createEvaluationGraph({ llm: model });

    const first = await evaluateApplication(request(), { insights, graph });
    if (!first.ok) throw new Error("evaluate failed");
    const application = fixtureApplicationDetail();
    const runInput = graphRunInputFor(application, criteriaForStage(application.job, application.currentStageId));
    const stored = (await insights.getById(first.card.insight.id))!;
    expect(stored.inputsHash).toBe(graph.inputsHash(runInput));
    await evaluateApplication(request(), { insights, graph });
    expect(score).toHaveBeenCalledTimes(1);

    await insights.upsert({ ...stored, inputsHash: "outra-entrada" });
    await evaluateApplication(request(), { insights, graph });
    expect(score).toHaveBeenCalledTimes(2);
  });

  it("does not reuse a finished audit made with another model configuration", async () => {
    const audits = createMemoryAuditStore();
    const insights = createMemoryInsightStore();
    const run = async (configKey: string) => {
      const model = llm(configKey);
      const blindGraph = createEvaluationGraph({ llm: model });
      const started = await startAudit(request(), {
        audits,
        insights,
        auditGraph: createAuditGraph({ originalGraph: createEvaluationGraph({ llm: model, mode: "original" }), blindGraph }),
        blindRedactionVersion: REDACTION_VERSION,
        blindConfigKey: blindGraph.configKey,
        schedule: (task) => task(),
      });
      if (!started.ok) throw new Error("audit did not start");
      await started.done;
      return started.card;
    };

    const first = await run("modelo-a");
    expect(first.assistantMessage).toMatch(/^Auditoria iniciada/u);
    const again = await run("modelo-a");
    expect(again.assistantMessage).toBe("Reutilizando auditoria pronta para esta etapa.");
    const otherModel = await run("modelo-b");
    expect(otherModel.assistantMessage).toMatch(/^Auditoria iniciada/u);
    expect(otherModel.audit.id).not.toBe(first.audit.id);
  });
});
