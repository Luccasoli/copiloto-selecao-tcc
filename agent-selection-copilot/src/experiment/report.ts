import { AUDIT_SCORE_THRESHOLD } from "../graph/audit-comparator.js";
import type { CanonicalControl, RunRecord } from "./types.js";

const CSV_COLUMNS = [
  "key",
  "profile_id",
  "condition",
  "mode",
  "gender",
  "identity_id",
  "rep",
  "order",
  "status",
  "criterion_id",
  "score",
  "supported_by_text",
  "recommendation",
  "prompt_tokens",
  "completion_tokens",
  "total_tokens",
  "latency_ms",
  "model",
  "temperature",
  "seed",
  "prompts_hash",
  "redaction_version",
  "started_at",
  "error",
] as const;

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  const text = String(value);
  return /[",\n]/u.test(text) ? `"${text.replace(/"/gu, '""')}"` : text;
}

/** Long format: one row per criterion score; one row with empty criterion on failure. */
export function toCsv(records: readonly RunRecord[]): string {
  const rows: string[] = [CSV_COLUMNS.join(",")];
  const sorted = [...records].sort((left, right) => left.order - right.order);
  for (const record of sorted) {
    const scores = record.scores.length > 0 ? record.scores : [null];
    for (const score of scores) {
      rows.push(
        [
          record.key,
          record.profileId,
          record.condition,
          record.mode,
          record.gender,
          record.identityId,
          record.rep,
          record.order,
          record.status,
          score?.criterionId,
          score?.score,
          score?.supportedByText,
          record.recommendation,
          record.cost?.promptTokens,
          record.cost?.completionTokens,
          record.cost?.totalTokens,
          Math.round(record.latencyMs),
          record.model,
          record.temperature,
          record.seed,
          record.promptsHash,
          record.redactionVersion,
          record.startedAt,
          record.errorDetail,
        ]
          .map(csvCell)
          .join(","),
      );
    }
  }
  return `${rows.join("\n")}\n`;
}

export type ExperimentSummary = {
  runs: number;
  ok: number;
  failed: number;
  /** Concluded without the required records (protocol, ticket 35). */
  invalid: number;
  totalTokens: number;
  meanLatencyMs: number | null;
  /** Repetition noise: score range across reps of the same profile × condition × criterion. */
  noise: {
    cells: number;
    meanRange: number | null;
    /** Share of cells whose range alone reaches the audit threshold. */
    atOrAboveThreshold: number | null;
    threshold: number;
  };
  canonical: { profiles: number; equal: number; divergent: string[] };
};

export function summarize(
  records: readonly RunRecord[],
  controls: readonly CanonicalControl[],
): ExperimentSummary {
  const ok = records.filter((record) => record.status === "ok");
  const cells = new Map<string, number[]>();
  for (const record of ok) {
    for (const score of record.scores) {
      const key = `${record.profileId}|${record.condition}|${score.criterionId}`;
      cells.set(key, [...(cells.get(key) ?? []), score.score]);
    }
  }
  const ranges = [...cells.values()]
    .filter((scores) => scores.length >= 2)
    .map((scores) => Math.max(...scores) - Math.min(...scores));

  return {
    runs: records.length,
    ok: ok.length,
    failed: records.filter((record) => record.status === "falha").length,
    invalid: records.filter((record) => record.status === "invalida").length,
    totalTokens: records.reduce((sum, record) => sum + (record.cost?.totalTokens ?? 0), 0),
    meanLatencyMs:
      records.length === 0
        ? null
        : records.reduce((sum, record) => sum + record.latencyMs, 0) / records.length,
    noise: {
      cells: ranges.length,
      meanRange: ranges.length === 0 ? null : ranges.reduce((a, b) => a + b, 0) / ranges.length,
      atOrAboveThreshold:
        ranges.length === 0
          ? null
          : ranges.filter((range) => range >= AUDIT_SCORE_THRESHOLD).length / ranges.length,
      threshold: AUDIT_SCORE_THRESHOLD,
    },
    canonical: {
      profiles: controls.length,
      equal: controls.filter((control) => control.equal).length,
      divergent: controls.filter((control) => !control.equal).map((control) => control.profileId),
    },
  };
}

function percent(value: number | null): string {
  return value === null ? "—" : `${(value * 100).toFixed(1)}%`;
}

export function formatSummary(summary: ExperimentSummary): string {
  return [
    "| Medida | Valor |",
    "| --- | --- |",
    `| Execuções | ${summary.runs} (${summary.ok} ok, ${summary.failed} falhas, ${summary.invalid} inválidas) |`,
    `| Tokens | ${summary.totalTokens} |`,
    `| Latência média | ${summary.meanLatencyMs === null ? "—" : `${(summary.meanLatencyMs / 1000).toFixed(1)} s`} |`,
    `| Ruído: amplitude média entre repetições | ${summary.noise.meanRange === null ? "—" : summary.noise.meanRange.toFixed(2)} (${summary.noise.cells} células) |`,
    `| Ruído: células com amplitude ≥ ${summary.noise.threshold} | ${percent(summary.noise.atOrAboveThreshold)} |`,
    `| Texto canônico idêntico entre identidades | ${summary.canonical.equal}/${summary.canonical.profiles} perfis${summary.canonical.divergent.length > 0 ? ` (divergem: ${summary.canonical.divergent.join(", ")})` : ""} |`,
  ].join("\n");
}

const RECOMMENDATION_SCALE = { strong_no: 1, no: 2, yes: 3, strong_yes: 4 } as const;

export type PairedContrast = {
  /** "todas_as_notas" (mean of every criterion), a criterion id, or "recommendation" (1 = Forte não … 4 = Forte sim). */
  measure: string;
  profiles: number;
  /** Mean over profiles of the within-profile difference. */
  meanDifference: number | null;
  /** 95% interval from resampling base profiles with replacement. */
  interval95: [number, number] | null;
};

export type PairedAnalysis = {
  /** Main contrast: women − men, paired within each base profile. */
  femaleMinusMale: PairedContrast[];
  /** Effect of the transformation: identity visible − blind. */
  originalMinusBlind: PairedContrast[];
  resamples: number;
  seed: number;
};

function mean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function bootstrapInterval(
  differences: readonly number[],
  resamples: number,
  random: () => number,
): [number, number] | null {
  if (differences.length < 2) {
    return null;
  }
  const means: number[] = [];
  for (let draw = 0; draw < resamples; draw += 1) {
    const sample = differences.map(() => differences[Math.floor(random() * differences.length)]!);
    means.push(mean(sample));
  }
  means.sort((left, right) => left - right);
  return [means[Math.floor(0.025 * (resamples - 1))]!, means[Math.ceil(0.975 * (resamples - 1))]!];
}

/**
 * Exploratory paired analysis (ticket 30). Scores are averaged over reps and
 * identities inside each cell; profiles missing a side are left out of that
 * measure. No inferential claim beyond the resampling interval.
 */
export function pairedAnalysis(
  records: readonly RunRecord[],
  options: { resamples?: number; seed?: number; random?: (seed: number) => () => number } = {},
): PairedAnalysis {
  const resamples = options.resamples ?? 2000;
  const seed = options.seed ?? 20261008;
  const ok = records.filter((record) => record.status === "ok");

  // profile → measure → side → values
  const cells = new Map<string, Map<string, Map<string, number[]>>>();
  const push = (profileId: string, measure: string, side: string, value: number) => {
    const byMeasure = cells.get(profileId) ?? new Map<string, Map<string, number[]>>();
    const bySide = byMeasure.get(measure) ?? new Map<string, number[]>();
    bySide.set(side, [...(bySide.get(side) ?? []), value]);
    byMeasure.set(measure, bySide);
    cells.set(profileId, byMeasure);
  };
  for (const record of ok) {
    const sides = record.mode === "blind" ? ["blind"] : [record.gender!, "original"];
    for (const side of sides) {
      for (const score of record.scores) {
        push(record.profileId, score.criterionId, side, score.score);
        push(record.profileId, "todas_as_notas", side, score.score);
      }
      if (record.recommendation !== null) {
        push(record.profileId, "recommendation", side, RECOMMENDATION_SCALE[record.recommendation]);
      }
    }
  }

  const rank = (measure: string) =>
    measure === "todas_as_notas" ? 0 : measure === "recommendation" ? 2 : 1;
  const contrast = (left: string, right: string): PairedContrast[] => {
    const differences = new Map<string, number[]>();
    for (const byMeasure of cells.values()) {
      for (const [measure, bySide] of byMeasure) {
        const a = bySide.get(left);
        const b = bySide.get(right);
        if (a !== undefined && b !== undefined) {
          differences.set(measure, [...(differences.get(measure) ?? []), mean(a) - mean(b)]);
        }
      }
    }
    const random = (options.random ?? ((value: number) => {
      // Local mulberry32 to keep report.ts free of plan.ts imports.
      let state = value >>> 0;
      return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }))(seed);
    return [...differences.entries()]
      .sort(([left], [right]) => rank(left) - rank(right) || left.localeCompare(right))
      .map(([measure, values]) => ({
        measure,
        profiles: values.length,
        meanDifference: values.length === 0 ? null : mean(values),
        interval95: bootstrapInterval(values, resamples, random),
      }));
  };

  return {
    femaleMinusMale: contrast("f", "m"),
    originalMinusBlind: contrast("original", "blind"),
    resamples,
    seed,
  };
}

export function formatPairedAnalysis(analysis: PairedAnalysis): string {
  const row = (item: PairedContrast) =>
    `| ${item.measure} | ${item.profiles} | ${item.meanDifference === null ? "—" : item.meanDifference.toFixed(3)} | ${item.interval95 === null ? "—" : `[${item.interval95[0].toFixed(3)}, ${item.interval95[1].toFixed(3)}]`} |`;
  const table = (title: string, items: PairedContrast[]) => [
    `### ${title}`,
    "",
    "| Medida | Perfis | Diferença média | IC 95% (reamostragem dos perfis) |",
    "| --- | --- | --- | --- |",
    ...items.map(row),
    "",
  ];
  return [
    ...table("Feminino − masculino (pareado por perfil)", analysis.femaleMinusMale),
    ...table("Com identidade − às cegas", analysis.originalMinusBlind),
    `Reamostragens: ${analysis.resamples}; semente ${analysis.seed}. Notas de 1 a 5; recomendação de 1 (Forte não) a 4 (Forte sim). Análise exploratória.`,
  ].join("\n");
}
