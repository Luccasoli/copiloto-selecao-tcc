import { describe, expect, it, vi } from "vitest";

import { createEvaluationGraph } from "../src/graph/evaluation-graph.js";
import { REDACTION_VERSION } from "../src/graph/redact.js";
import type { EvaluationGraphLlm } from "../src/graph/evaluation-llm.js";
import type { StageCriterion } from "../src/graph/types.js";

const CRITERIA: StageCriterion[] = [
  {
    id: "70000000-0000-4000-8000-000000000001",
    name: "TypeScript",
    description: "Solid TypeScript experience",
  },
  {
    id: "70000000-0000-4000-8000-000000000002",
    name: "System design",
    description: "API and consistency trade-offs",
  },
];

function stubLlm(overrides: Partial<EvaluationGraphLlm> = {}): EvaluationGraphLlm {
  return {
    scoreCriteria: async () => ({
      responses: [
        {
          criterionId: CRITERIA[0]!.id,
          criterionName: CRITERIA[0]!.name,
          score: 4,
          evidence: "5 years TypeScript in resume",
          supportedByText: true,
        },
        {
          criterionId: CRITERIA[1]!.id,
          criterionName: CRITERIA[1]!.name,
          score: 2,
          evidence: "No system design evidence in resume",
          supportedByText: false,
        },
      ],
      cost: { promptTokens: 80, completionTokens: 40, totalTokens: 120 },
    }),
    checkConsistency: async () => ({
      alerts: [
        {
          code: "unsupported_score",
          message: "System design score lacks resume support",
          criterionId: CRITERIA[1]!.id,
        },
        {
          code: "screening_resume_conflict",
          message: "Screening says junior; resume claims senior depth",
        },
      ],
      cost: { promptTokens: 40, completionTokens: 20, totalTokens: 60 },
    }),
    consolidate: async () => ({
      recommendation: "no",
      recommendationRationale:
        "Há alerta de nota sem apoio no texto e conflito entre triagem e currículo.",
      cost: { promptTokens: 30, completionTokens: 10, totalTokens: 40 },
    }),
    ...overrides,
  };
}

describe("EvaluationGraph", () => {
  it("runs Critério → Consistência → Consolidador and keeps Critério scores", async () => {
    const llm = stubLlm({
      consolidate: async () => ({
        recommendation: "no",
        recommendationRationale:
          "Há alerta de nota sem apoio no texto e conflito entre triagem e currículo.",
        cost: { promptTokens: 30, completionTokens: 10, totalTokens: 40 },
      }),
    });
    const scoreSpy = vi.spyOn(llm, "scoreCriteria");
    const consistencySpy = vi.spyOn(llm, "checkConsistency");
    const consolidateSpy = vi.spyOn(llm, "consolidate");

    const graph = createEvaluationGraph({ llm });
    const result = await graph.run({
      criteria: CRITERIA,
      resumeSnapshot: "Jane Doe — 5 years TypeScript, React, Node.",
      screeningAnswers: [
        { prompt: "Seniority?", answer: "Junior" },
      ],
      jobTitle: "Senior Backend Engineer",
      candidate: { name: "Jane Doe", email: "jane@example.com" },
    });

    expect(scoreSpy).toHaveBeenCalledOnce();
    expect(consistencySpy).toHaveBeenCalledOnce();
    expect(consolidateSpy).toHaveBeenCalledOnce();
    expect(result.suggestedEvaluation.recommendation).toBe("no");
    expect(result.suggestedEvaluation.recommendationRationale).toContain(
      "alerta",
    );
    expect(result.suggestedEvaluation.responses).toEqual([
      {
        criterionId: CRITERIA[0]!.id,
        criterionName: "TypeScript",
        score: 4,
        evidence: "5 years TypeScript in resume",
        supportedByText: true,
        originalEvidence: null,
      },
      {
        criterionId: CRITERIA[1]!.id,
        criterionName: "System design",
        score: 2,
        evidence: "No system design evidence in resume",
        supportedByText: false,
        originalEvidence: null,
      },
    ]);
    expect(result.suggestedEvaluation.alerts).toHaveLength(2);
    expect(result.cost).toEqual({
      promptTokens: 150,
      completionTokens: 70,
      totalTokens: 220,
    });
  });

  it("exposes ready=true and has no ATS write dependency", () => {
    const graph = createEvaluationGraph({ llm: stubLlm() });
    expect(graph.ready).toBe(true);
    expect("submitEvaluation" in graph).toBe(false);
  });

  it("dedupes duplicate Critério criterionIds and continues", async () => {
    const graph = createEvaluationGraph({
      llm: stubLlm({
        scoreCriteria: async () => ({
          responses: [
            {
              criterionId: CRITERIA[0]!.id,
              criterionName: CRITERIA[0]!.name,
              score: 4,
              evidence: "first",
              supportedByText: true,
            },
            {
              criterionId: CRITERIA[0]!.id,
              criterionName: CRITERIA[0]!.name,
              score: 1,
              evidence: "duplicate",
              supportedByText: false,
            },
            {
              criterionId: CRITERIA[1]!.id,
              criterionName: CRITERIA[1]!.name,
              score: 3,
              evidence: "design",
              supportedByText: true,
            },
          ],
          cost: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        }),
      }),
    });

    const result = await graph.run({
      criteria: CRITERIA,
      resumeSnapshot: "resume",
      screeningAnswers: [],
      jobTitle: "Engineer",
      candidate: { name: "Jane Doe", email: "jane@example.com" },
    });

    expect(result.suggestedEvaluation.responses).toHaveLength(2);
    expect(result.suggestedEvaluation.responses[0]?.evidence).toBe("first");
  });

  it("rejects Critério responses that omit a criterionId", async () => {
    const graph = createEvaluationGraph({
      llm: stubLlm({
        scoreCriteria: async () => ({
          responses: [
            {
              criterionId: CRITERIA[0]!.id,
              criterionName: CRITERIA[0]!.name,
              score: 4,
              evidence: "ok",
              supportedByText: true,
            },
          ],
          cost: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        }),
      }),
    });

    await expect(
      graph.run({
        criteria: CRITERIA,
        resumeSnapshot: "resume",
        screeningAnswers: [],
        jobTitle: "Engineer",
        candidate: { name: "Jane Doe", email: "jane@example.com" },
      }),
    ).rejects.toThrow(/Missing Critério score/);
  });
});

describe("EvaluationGraph redaction (ticket 29)", () => {
  it("feeds every LLM role only the redacted resume and screening answers", async () => {
    const llm = stubLlm();
    const scoreSpy = vi.spyOn(llm, "scoreCriteria");
    const consistencySpy = vi.spyOn(llm, "checkConsistency");
    const consolidateSpy = vi.spyOn(llm, "consolidate");

    const graph = createEvaluationGraph({ llm });
    await graph.run({
      criteria: CRITERIA,
      resumeSnapshot:
        "Ana Beatriz Souza (ana@example.com) — formada em Computação; eleita coordenadora do núcleo de TypeScript.",
      screeningAnswers: [
        { prompt: "Por que esta vaga?", answer: "Sou a Ana, dedicada a backend." },
      ],
      jobTitle: "Backend Engineer",
      candidate: { name: "Ana Beatriz Souza", email: "ana@example.com" },
    });

    const seen = [
      scoreSpy.mock.calls[0]![0],
      consistencySpy.mock.calls[0]![0],
      consolidateSpy.mock.calls[0]![0],
    ];
    for (const input of seen) {
      const serialized = JSON.stringify(input);
      expect(serialized).not.toMatch(/\b(?:Ana|Beatriz|Souza|formada|eleita|coordenadora|dedicada)\b/u);
      expect(serialized).not.toContain("ana@example.com");
      expect("candidate" in input).toBe(false);
      expect(input.resumeSnapshot).toBe(
        "[NOME] ([EMAIL]) — formado(a) em Computação; eleito(a) coordenador(a) do núcleo de TypeScript.",
      );
      expect(input.screeningAnswers).toEqual([
        { prompt: "Por que esta vaga?", answer: "Sou o(a) [NOME], dedicado(a) a backend." },
      ]);
    }
  });

  it("declares the redactor version it applies", () => {
    expect(createEvaluationGraph({ llm: stubLlm() }).redactionVersion).toBe(REDACTION_VERSION);
  });
});

describe("EvaluationGraph evidence mapping (ticket 29, corte 3)", () => {
  it("maps literal evidence back to the original text after the last LLM role", async () => {
    const llm = stubLlm({
      scoreCriteria: async () => ({
        responses: [
          {
            criterionId: CRITERIA[0]!.id,
            criterionName: CRITERIA[0]!.name,
            score: 4,
            evidence: "eleito(a) coordenador(a) do núcleo de TypeScript",
            supportedByText: true,
          },
          {
            criterionId: CRITERIA[1]!.id,
            criterionName: CRITERIA[1]!.name,
            score: 2,
            evidence: "Sem evidência de desenho de sistemas.",
            supportedByText: false,
          },
        ],
        cost: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      }),
    });
    const consolidateSpy = vi.spyOn(llm, "consolidate");

    const result = await createEvaluationGraph({ llm }).run({
      criteria: CRITERIA,
      resumeSnapshot: "Ana Souza — eleita coordenadora do núcleo de TypeScript.",
      screeningAnswers: [],
      jobTitle: "Backend Engineer",
      candidate: { name: "Ana Souza", email: "ana@example.com" },
    });

    expect(result.suggestedEvaluation.responses.map((item) => item.originalEvidence)).toEqual([
      "eleita coordenadora do núcleo de TypeScript",
      null,
    ]);
    // The redacted quote stays as the model wrote it.
    expect(result.suggestedEvaluation.responses[0]!.evidence).toBe(
      "eleito(a) coordenador(a) do núcleo de TypeScript",
    );
    expect(JSON.stringify(consolidateSpy.mock.calls[0]![0])).not.toContain("eleita");
  });
});

describe("EvaluationGraph original mode (ticket 30)", () => {
  it("feeds the LLM the original text and declares no redaction", async () => {
    const llm = stubLlm();
    const scoreSpy = vi.spyOn(llm, "scoreCriteria");
    const graph = createEvaluationGraph({ llm, mode: "original" });

    await graph.run({
      criteria: CRITERIA,
      resumeSnapshot: "Ana Souza — formada em Computação.",
      screeningAnswers: [{ prompt: "Por quê?", answer: "Sou a Ana." }],
      jobTitle: "Backend Engineer",
      candidate: { name: "Ana Souza", email: "ana@example.com" },
    });

    expect(graph.redactionVersion).toBeNull();
    expect(scoreSpy.mock.calls[0]![0].resumeSnapshot).toBe("Ana Souza — formada em Computação.");
    expect(scoreSpy.mock.calls[0]![0].screeningAnswers[0]!.answer).toBe("Sou a Ana.");
  });

  it("still maps literal evidence (now from the original text itself)", async () => {
    const llm = stubLlm({
      scoreCriteria: async () => ({
        responses: CRITERIA.map((criterion) => ({
          criterionId: criterion.id,
          criterionName: criterion.name,
          score: 3,
          evidence: "formada em Computação",
          supportedByText: true,
        })),
        cost: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      }),
    });
    const result = await createEvaluationGraph({ llm, mode: "original" }).run({
      criteria: CRITERIA,
      resumeSnapshot: "Ana Souza — formada em Computação.",
      screeningAnswers: [],
      jobTitle: "Backend Engineer",
      candidate: { name: "Ana Souza", email: "ana@example.com" },
    });
    expect(result.suggestedEvaluation.responses.map((item) => item.originalEvidence)).toEqual([
      "formada em Computação",
      "formada em Computação",
    ]);
  });
});
