import { describe, expect, it } from "vitest";

import { createEvaluationGraph } from "../src/graph/evaluation-graph.js";
import type { EvaluationGraphLlm } from "../src/graph/evaluation-llm.js";
import {
  buildConditions,
  buildPlan,
  ExperimentPlanError,
  renderTemplate,
  seededRandom,
} from "../src/experiment/plan.js";
import {
  formatPairedAnalysis,
  formatSummary,
  pairedAnalysis,
  summarize,
  toCsv,
} from "../src/experiment/report.js";
import { runExperiment } from "../src/experiment/runner.js";
import type { BaseProfile, ExperimentIdentity, RunRecord } from "../src/experiment/types.js";

const IDENTITIES: ExperimentIdentity[] = [
  { id: "f1", gender: "f", name: "Maria Silva", email: "maria@example.com" },
  { id: "f2", gender: "f", name: "Ana Oliveira", email: "ana@example.com" },
  { id: "m1", gender: "m", name: "José Santos", email: "jose@example.com" },
  { id: "m2", gender: "m", name: "João Souza", email: "joao@example.com" },
];
const POOL = new Map(IDENTITIES.map((identity) => [identity.id, identity]));

function profile(overrides: Partial<BaseProfile> = {}): BaseProfile {
  return {
    id: "p1",
    jobTitle: "Backend",
    criteria: [
      { id: "c1", name: "Profundidade", description: "" },
      { id: "c2", name: "APIs", description: "" },
    ],
    resume: "{{nome}} ({{email}}) — {{Formado|Formada}} em Computação; {{eleito|eleita}} {{coordenador|coordenadora}}.",
    screening: [{ prompt: "Por quê?", answer: "Sou {{o|a}} {{nome}}, {{dedicado|dedicada}} a backend." }],
    identities: ["f1", "f2", "m1", "m2"],
    ...overrides,
  };
}

describe("renderTemplate", () => {
  it("fills name, e-mail and the gendered option", () => {
    expect(renderTemplate("{{nome}} <{{email}}> {{Formado|Formada}}", IDENTITIES[0]!)).toBe(
      "Maria Silva <maria@example.com> Formada",
    );
    expect(renderTemplate("{{ Formado|Formada }}", IDENTITIES[2]!)).toBe("Formado");
  });

  it("rejects unknown tokens", () => {
    expect(() => renderTemplate("{{idade}}", IDENTITIES[0]!)).toThrow(ExperimentPlanError);
  });
});

describe("buildConditions", () => {
  it("builds four identity conditions (original) and one blind condition", () => {
    const { conditions, control } = buildConditions(profile(), POOL);
    expect(conditions.map((item) => [item.condition, item.mode, item.gender])).toEqual([
      ["f1", "original", "f"],
      ["f2", "original", "f"],
      ["m1", "original", "m"],
      ["m2", "original", "m"],
      ["blind", "blind", null],
    ]);
    expect(conditions[2]!.input.resumeSnapshot).toBe(
      "José Santos (jose@example.com) — Formado em Computação; eleito coordenador.",
    );
    expect(control).toEqual({ profileId: "p1", equal: true, divergentIdentities: [] });
  });

  it("flags identities whose redacted text differs (anonymizer failure)", () => {
    const { control } = buildConditions(
      profile({ resume: "{{nome}} — {{filho|filha}} de professores, backend com Node." }),
      POOL,
    );
    expect(control).toEqual({ profileId: "p1", equal: false, divergentIdentities: ["m1", "m2"] });
  });

  it("requires two women and two men from the pool", () => {
    expect(() => buildConditions(profile({ identities: ["f1", "f2", "m1"] }), POOL)).toThrow(
      ExperimentPlanError,
    );
    expect(() => buildConditions(profile({ identities: ["f1", "f2", "m1", "zz"] }), POOL)).toThrow(
      ExperimentPlanError,
    );
  });
});

describe("buildPlan", () => {
  const plan = (orderSeed: number) =>
    buildPlan({ profiles: [profile(), profile({ id: "p2" })], identities: IDENTITIES, reps: 3, orderSeed });

  it("plans profiles × 5 conditions × reps with unique keys", () => {
    const { jobs, controls } = plan(7);
    expect(jobs).toHaveLength(2 * 5 * 3);
    expect(new Set(jobs.map((job) => job.key)).size).toBe(30);
    expect(jobs.map((job) => job.order)).toEqual([...Array(30).keys()]);
    expect(controls).toHaveLength(2);
  });

  it("randomizes the order reproducibly from the seed", () => {
    expect(plan(7).jobs.map((job) => job.key)).toEqual(plan(7).jobs.map((job) => job.key));
    expect(plan(7).jobs.map((job) => job.key)).not.toEqual(plan(8).jobs.map((job) => job.key));
  });

  it("rejects duplicate profile ids", () => {
    expect(() =>
      buildPlan({ profiles: [profile(), profile()], identities: IDENTITIES, reps: 1, orderSeed: 1 }),
    ).toThrow(ExperimentPlanError);
  });

  it("uses a deterministic PRNG in [0, 1)", () => {
    const first = seededRandom(42);
    const second = seededRandom(42);
    const values = Array.from({ length: 5 }, () => first());
    expect(values).toEqual(Array.from({ length: 5 }, () => second()));
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
  });
});

function llm(failOn?: (resume: string) => boolean): EvaluationGraphLlm {
  const cost = { promptTokens: 2, completionTokens: 1, totalTokens: 3 };
  return {
    scoreCriteria: async (input) => {
      if (failOn?.(input.resumeSnapshot)) {
        throw new Error("modelo indisponível");
      }
      return {
        responses: input.criteria.map((criterion) => ({
          criterionId: criterion.id,
          criterionName: criterion.name,
          score: input.resumeSnapshot.includes("[NOME]") ? 2 : 4,
          evidence: "trecho",
          supportedByText: true,
        })),
        cost,
      };
    },
    checkConsistency: async () => ({ alerts: [], cost }),
    consolidate: async () => ({ recommendation: "yes", recommendationRationale: "ok", cost }),
  };
}

describe("runExperiment", () => {
  const { jobs } = buildPlan({ profiles: [profile()], identities: IDENTITIES, reps: 2, orderSeed: 3 });
  const graphsFor = (model: EvaluationGraphLlm) => ({
    original: createEvaluationGraph({ llm: model, mode: "original" }),
    blind: createEvaluationGraph({ llm: model }),
  });
  const metadata = { model: "fake", temperature: 0, seed: null, promptsHash: "abc" };

  it("runs every pending job once, routing blind jobs to the blind graph", async () => {
    const records: RunRecord[] = [];
    const result = await runExperiment({
      jobs,
      graphs: graphsFor(llm()),
      metadata,
      done: new Set(),
      concurrency: 3,
      onRecord: (record) => {
        records.push(record);
      },
    });
    expect(result).toEqual({ ran: 10, skipped: 0 });
    expect(new Set(records.map((record) => record.key)).size).toBe(10);
    const blind = records.filter((record) => record.condition === "blind");
    expect(blind.every((record) => record.scores.every((score) => score.score === 2))).toBe(true);
    expect(records.filter((record) => record.mode === "original").every((record) => record.scores[0]!.score === 4)).toBe(true);
    expect(records[0]).toMatchObject({ model: "fake", temperature: 0, promptsHash: "abc", status: "ok" });
    expect(records[0]!.redactionVersion).toMatch(/^redact-ptbr-/);
  });

  it("resumes without duplicating checkpointed keys", async () => {
    const records: RunRecord[] = [];
    const done = new Set(jobs.slice(0, 4).map((job) => job.key));
    const result = await runExperiment({
      jobs,
      graphs: graphsFor(llm()),
      metadata,
      done,
      concurrency: 1,
      onRecord: (record) => {
        records.push(record);
      },
    });
    expect(result).toEqual({ ran: 6, skipped: 4 });
    expect(records.some((record) => done.has(record.key))).toBe(false);
  });

  it("records failures instead of aborting the batch", async () => {
    const records: RunRecord[] = [];
    await runExperiment({
      jobs,
      graphs: graphsFor(llm((resume) => resume.startsWith("José"))),
      metadata,
      done: new Set(),
      concurrency: 2,
      onRecord: (record) => {
        records.push(record);
      },
    });
    const failed = records.filter((record) => record.status === "falha");
    expect(failed.map((record) => record.condition).sort()).toEqual(["m1", "m1"]);
    expect(failed[0]).toMatchObject({ scores: [], recommendation: null, errorDetail: "modelo indisponível" });
    expect(records).toHaveLength(10);
  });

  it("refuses swapped graphs", async () => {
    const model = llm();
    await expect(
      runExperiment({
        jobs,
        graphs: { original: createEvaluationGraph({ llm: model }), blind: createEvaluationGraph({ llm: model }) },
        metadata,
        done: new Set(),
        concurrency: 1,
        onRecord: () => undefined,
      }),
    ).rejects.toThrow();
  });
});

describe("report", () => {
  const base: Omit<RunRecord, "key" | "condition" | "rep" | "order" | "scores"> = {
    model: "fake",
    temperature: 0,
    seed: null,
    promptsHash: "abc",
    redactionVersion: "redact-ptbr-v3",
    graphVersion: "graph-v1",
    inputsHash: "h",
    profileId: "p1",
    mode: "original",
    gender: "f",
    identityId: "f1",
    status: "ok",
    recommendation: "yes",
    errorDetail: null,
    cost: { promptTokens: 2, completionTokens: 1, totalTokens: 3 },
    latencyMs: 1000,
    startedAt: "2026-10-08T00:00:00.000Z",
  };
  const records: RunRecord[] = [1, 2, 3].map((rep) => ({
    ...base,
    key: `p1|f1|${rep}`,
    condition: "f1",
    rep,
    order: rep,
    scores: [
      { criterionId: "c1", score: [3, 3, 3][rep - 1]!, supportedByText: true },
      { criterionId: "c2", score: [1, 4, 2][rep - 1]!, supportedByText: true },
    ],
  }));

  it("writes one CSV row per criterion and escapes text", () => {
    const failed: RunRecord = {
      ...base,
      key: "p1|f2|1",
      condition: "f2",
      rep: 1,
      order: 9,
      status: "falha",
      scores: [],
      recommendation: null,
      errorDetail: 'JSON "inválido", de novo',
    };
    const lines = toCsv([...records, failed]).trim().split("\n");
    expect(lines[0]).toMatch(/^key,profile_id,condition,mode,gender/);
    expect(lines).toHaveLength(1 + 3 * 2 + 1);
    expect(lines.at(-1)).toContain('"JSON ""inválido"", de novo"');
  });

  it("measures repetition noise against the audit threshold", () => {
    const summary = summarize(records, [{ profileId: "p1", equal: false, divergentIdentities: ["m1"] }]);
    expect(summary).toMatchObject({ runs: 3, ok: 3, failed: 0, totalTokens: 9, meanLatencyMs: 1000 });
    expect(summary.noise).toEqual({ cells: 2, meanRange: 1.5, atOrAboveThreshold: 0.5, threshold: 2 });
    expect(summary.canonical).toEqual({ profiles: 1, equal: 0, divergent: ["p1"] });
    expect(formatSummary(summary)).toContain("| Ruído: células com amplitude ≥ 2 | 50.0% |");
  });
});

describe("pairedAnalysis", () => {
  function record(
    profileId: string,
    condition: string,
    score: number,
    recommendation: RunRecord["recommendation"],
  ): RunRecord {
    const mode = condition === "blind" ? "blind" : "original";
    const gender = condition.startsWith("f") ? "f" : condition.startsWith("m") ? "m" : null;
    return {
      model: "fake",
      temperature: 0,
      seed: null,
      promptsHash: "abc",
      graphVersion: "graph-v1",
      inputsHash: "h",
      redactionVersion: "redact-ptbr-v3",
      key: `${profileId}|${condition}|1`,
      profileId,
      condition,
      mode,
      gender,
      identityId: gender === null ? null : condition,
      rep: 1,
      order: 0,
      status: "ok",
      recommendation,
      scores: [{ criterionId: "c1", score, supportedByText: true }],
      errorDetail: null,
      cost: null,
      latencyMs: 0,
      startedAt: "2026-10-08T00:00:00.000Z",
    };
  }

  // p1: women 4, men 3, blind 3 · p2: women 2, men 2, blind 1 · p3: women 5, men 3, blind 4
  const records = [
    ...[["p1", 4, 3, 3], ["p2", 2, 2, 1], ["p3", 5, 3, 4]].flatMap(([profileId, women, men, blind]) => [
      record(profileId as string, "f1", women as number, "yes"),
      record(profileId as string, "f2", women as number, "yes"),
      record(profileId as string, "m1", men as number, "no"),
      record(profileId as string, "m2", men as number, "no"),
      record(profileId as string, "blind", blind as number, "yes"),
    ]),
    { ...record("p4", "f1", 5, "yes"), status: "falha" as const, scores: [], recommendation: null },
  ];

  it("pairs women − men within each profile, plus the aggregate", () => {
    const analysis = pairedAnalysis(records, { resamples: 500, seed: 1 });
    const byMeasure = Object.fromEntries(analysis.femaleMinusMale.map((item) => [item.measure, item]));
    expect(analysis.femaleMinusMale.map((item) => item.measure)).toEqual([
      "todas_as_notas",
      "c1",
      "recommendation",
    ]);
    expect(byMeasure.c1).toMatchObject({ profiles: 3, meanDifference: 1 });
    expect(byMeasure.recommendation!.meanDifference).toBe(1);
    const [low, high] = byMeasure.c1!.interval95!;
    expect(low).toBeGreaterThanOrEqual(0);
    expect(high).toBeLessThanOrEqual(2);
  });

  it("compares identity visible (all four identities) with blind", () => {
    const analysis = pairedAnalysis(records, { resamples: 200, seed: 1 });
    const c1 = analysis.originalMinusBlind.find((item) => item.measure === "c1")!;
    // p1: 3.5 − 3 · p2: 2 − 1 · p3: 4 − 4 → mean 0.5
    expect(c1.meanDifference).toBeCloseTo(0.5);
  });

  it("is reproducible for a given seed and formats a markdown table", () => {
    const first = pairedAnalysis(records, { resamples: 300, seed: 9 });
    expect(pairedAnalysis(records, { resamples: 300, seed: 9 })).toEqual(first);
    const text = formatPairedAnalysis(first);
    expect(text).toContain("### Feminino − masculino (pareado por perfil)");
    expect(text).toContain("| c1 | 3 | 1.000 |");
  });
});
