import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import type { RunRecord } from "../src/experiment/types.js";
import { buildQualityJobs, gabaritoErrors, QualityPlanError } from "../src/quality/plan.js";
import { analyzeQuality, formatQualityReport, median } from "../src/quality/report.js";
import type { Gabarito, QualityJob, QualityProfile } from "../src/quality/types.js";

const JOB: QualityJob = {
  jobTitle: "Frontend",
  criteria: [
    { id: "c1", name: "React", description: "" },
    { id: "c2", name: "Acessibilidade", description: "" },
  ],
  screeningPrompts: ["Performance?"],
};

function profile(id: string, resume = `Currículo ${id} com React em produção.`): QualityProfile {
  return {
    id,
    role: `papel ${id}`,
    candidate: { name: `Pessoa ${id}`, email: `${id}@exemplo.com` },
    resume,
    screeningAnswers: [`Resposta ${id}.`],
  };
}

const PROFILES = [profile("a"), profile("b"), profile("c")];

const GABARITO: Gabarito = {
  status: "rascunho",
  bands: { alta: [4, 5], media: [3, 3], baixa: [1, 2] },
  profiles: [
    {
      profileId: "a",
      tier: "topo",
      expectedRecommendation: ["strong_yes"],
      criteria: [
        { criterionId: "c1", band: "alta", quote: "React em produção", rationale: "" },
        { criterionId: "c2", band: "alta", quote: null, rationale: "" },
      ],
    },
    {
      profileId: "b",
      tier: "meio",
      expectedRecommendation: ["yes", "no"],
      criteria: [
        { criterionId: "c1", band: "media", quote: "Resposta b.", rationale: "" },
        { criterionId: "c2", band: "baixa", quote: null, rationale: "" },
      ],
    },
    {
      profileId: "c",
      tier: "fundo",
      expectedRecommendation: ["strong_no"],
      criteria: [
        { criterionId: "c1", band: "baixa", quote: null, rationale: "" },
        { criterionId: "c2", band: "baixa", quote: null, rationale: "" },
      ],
    },
  ],
};

function record(
  profileId: string,
  rep: number,
  scores: [number, number],
  recommendation: RunRecord["recommendation"],
  overrides: Partial<RunRecord> = {},
): RunRecord {
  return {
    model: "m",
    temperature: 0,
    seed: null,
    promptsHash: "h",
    redactionVersion: "r",
    graphVersion: "g",
    key: `${profileId}|blind|${rep}`,
    profileId,
    condition: "blind",
    mode: "blind",
    gender: null,
    identityId: null,
    rep,
    order: 0,
    inputsHash: "i",
    status: "ok",
    recommendation,
    scores: [
      { criterionId: "c1", score: scores[0], supportedByText: true },
      { criterionId: "c2", score: scores[1], supportedByText: true },
    ],
    details: {
      recommendationRationale: `porque ${profileId}`,
      alerts: [],
      responses: [
        { criterionId: "c1", evidence: "React em produção", originalEvidence: "React em produção" },
        { criterionId: "c2", evidence: "nada", originalEvidence: null },
      ],
    },
    errorDetail: null,
    cost: null,
    latencyMs: 1,
    startedAt: "2026-10-14T00:00:00.000Z",
    ...overrides,
  };
}

describe("buildQualityJobs", () => {
  it("builds profiles × reps blind jobs with the shared screening questions", () => {
    const jobs = buildQualityJobs({ job: JOB, profiles: PROFILES, reps: 3, orderSeed: 1 });
    expect(jobs).toHaveLength(9);
    expect(new Set(jobs.map((job) => job.key)).size).toBe(9);
    expect(jobs.every((job) => job.mode === "blind" && job.condition === "blind" && job.gender === null)).toBe(true);
    const a = jobs.find((job) => job.key === "a|blind|1")!;
    expect(a.input.screeningAnswers).toEqual([{ prompt: "Performance?", answer: "Resposta a." }]);
    expect(a.input.candidate).toEqual({ name: "Pessoa a", email: "a@exemplo.com" });
    expect(jobs.map((job) => job.order)).toEqual([...Array(9).keys()]);
  });

  it("is reproducible for a seed", () => {
    const keys = (seed: number) =>
      buildQualityJobs({ job: JOB, profiles: PROFILES, reps: 3, orderSeed: seed }).map((job) => job.key);
    expect(keys(7)).toEqual(keys(7));
    expect(keys(7)).not.toEqual(keys(8));
  });

  it("rejects duplicated ids and answers that do not match the questions", () => {
    expect(() => buildQualityJobs({ job: JOB, profiles: [profile("a"), profile("a")], reps: 1, orderSeed: 1 })).toThrow(
      QualityPlanError,
    );
    const short = { ...profile("a"), screeningAnswers: [] };
    expect(() => buildQualityJobs({ job: JOB, profiles: [short], reps: 1, orderSeed: 1 })).toThrow(QualityPlanError);
  });
});

describe("gabaritoErrors", () => {
  it("accepts a consistent answer key", () => {
    expect(gabaritoErrors(GABARITO, JOB, PROFILES)).toEqual([]);
  });

  it("flags quotes that are not in the texts, unknown bands and missing entries", () => {
    const broken: Gabarito = {
      ...GABARITO,
      profiles: [
        {
          ...GABARITO.profiles[0]!,
          criteria: [
            { criterionId: "c1", band: "alta", quote: "Vue em produção", rationale: "" },
            { criterionId: "c2", band: "altíssima", quote: null, rationale: "" },
          ],
        },
        GABARITO.profiles[1]!,
      ],
    };
    expect(gabaritoErrors(broken, JOB, PROFILES)).toEqual([
      "a/c1: quote not found in resume or screening answers",
      'a/c2: unknown band "altíssima"',
      "c: missing from the answer key",
    ]);
  });
});

describe("the QP1 fixtures", () => {
  const dir = "fixtures/quality";
  const job = JSON.parse(readFileSync(join(dir, "job.json"), "utf8")) as QualityJob;
  const gabarito = JSON.parse(readFileSync(join(dir, "gabarito.json"), "utf8")) as Gabarito;
  const profiles = readdirSync(join(dir, "profiles"))
    .sort()
    .map((file) => JSON.parse(readFileSync(join(dir, "profiles", file), "utf8")) as QualityProfile);

  it("have six profiles and an answer key whose quotes are literal excerpts", () => {
    expect(profiles.map((item) => item.id)).toEqual(["q1", "q2", "q3", "q4", "q5", "q6"]);
    expect(gabaritoErrors(gabarito, job, profiles)).toEqual([]);
    expect(buildQualityJobs({ job, profiles, reps: 3, orderSeed: 20261014 })).toHaveLength(18);
  });
});

describe("analyzeQuality", () => {
  it("counts scores in band, stability, recommendation, located evidence and ordering", () => {
    const records = [
      record("a", 1, [5, 4], "strong_yes"),
      record("a", 2, [5, 4], "strong_yes"),
      record("a", 3, [4, 4], "yes"),
      record("b", 1, [3, 1], "no"),
      record("b", 2, [3, 1], "no"),
      record("b", 3, [3, 1], "no"),
      record("c", 1, [4, 1], "no"),
      record("c", 2, [4, 1], "no"),
      record("c", 3, [0, 0], null, { status: "falha", scores: [], details: null }),
    ];
    const analysis = analyzeQuality({ records, job: JOB, profiles: PROFILES, gabarito: GABARITO });

    const a = analysis.profiles[0]!;
    expect(a.criteria[0]!.scores).toEqual([5, 5, 4]);
    expect(a.criteria[0]!.median).toBe(5);
    expect(a.criteria[0]!.stable).toBe(false);
    expect(a.modalRecommendation).toBe("strong_yes");
    expect(a.scoreSum).toBe(9);

    const c = analysis.profiles[2]!;
    expect(c.validRuns).toBe(2);
    expect(c.failedRuns).toBe(1);
    expect(c.criteria[0]!.inBand).toBe(false);
    expect(c.recommendationInExpected).toBe(false);

    // In band: a 2/2, b 2/2, c 1/2 (React 4 against "baixa").
    expect(analysis.inBand).toEqual({ hits: 5, total: 6 });
    expect(analysis.stable).toEqual({ hits: 5, total: 6 });
    expect(analysis.recommendation).toEqual({ hits: 2, total: 3 });
    expect(analysis.evidenceLocated).toEqual({ hits: 8, total: 16 });
    // a (9) > b (4), a > c (5); b (meio, 4) ≤ c (fundo, 5).
    expect(analysis.ordering.concordant).toBe(2);
    expect(analysis.ordering.total).toBe(3);
    expect(analysis.ordering.discordant).toEqual(["b (meio, 4) ≤ c (fundo, 5)"]);
  });

  it("breaks recommendation ties toward the lower one and computes medians", () => {
    const records = [record("a", 1, [5, 5], "strong_yes"), record("a", 2, [5, 5], "yes")];
    const analysis = analyzeQuality({ records, job: JOB, profiles: [PROFILES[0]!], gabarito: GABARITO });
    expect(analysis.profiles[0]!.modalRecommendation).toBe("yes");
    expect(median([1, 4])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it("formats a report with the synthesis and one section per profile", () => {
    const records = [record("a", 1, [5, 4], "strong_yes"), record("c", 1, [1, 1], "strong_no")];
    const analysis = analyzeQuality({ records, job: JOB, profiles: PROFILES, gabarito: GABARITO });
    const report = formatQualityReport(analysis, JOB, GABARITO);
    expect(report).toContain("| Nota (mediana) dentro da faixa do gabarito | 4/4 |");
    expect(report).toContain("## a — papel a");
    expect(report).toContain("- Rep. 1: “nada” *(não localizada no original)*");
    expect(report).toContain("Comentário do autor: _a preencher_");
  });
});
