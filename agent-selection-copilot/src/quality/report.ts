import type { RunRecord } from "../experiment/types.js";
import type { InsightRecommendation } from "../insights/types.js";
import type { Gabarito, QualityJob, QualityProfile, QualityTier } from "./types.js";

/**
 * QP1 report: compares the blind runs with the answer key. Counts only, no
 * statistical test; whether an evidence actually
 * supports its score is left to the author's reading, so the report prints it.
 */

const RECOMMENDATION_ORDER: Record<InsightRecommendation, number> = {
  strong_no: 0,
  no: 1,
  yes: 2,
  strong_yes: 3,
};

const RECOMMENDATION_LABEL: Record<InsightRecommendation, string> = {
  strong_no: "Forte não",
  no: "Não",
  yes: "Sim",
  strong_yes: "Forte sim",
};

const TIER_RANK: Record<QualityTier, number> = { topo: 0, meio: 1, fundo: 2 };

export type CriterionOutcome = {
  profileId: string;
  criterionId: string;
  band: string;
  range: [number, number];
  /** Scores of the valid runs, in repetition order. */
  scores: number[];
  median: number | null;
  inBand: boolean | null;
  /** All valid runs gave the same score (null with fewer than two runs). */
  stable: boolean | null;
  /** Per run: the evidence as returned, and its location in the original text. */
  evidence: Array<{ rep: number; evidence: string; originalEvidence: string | null }>;
};

export type ProfileOutcome = {
  profileId: string;
  role: string;
  tier: QualityTier;
  validRuns: number;
  failedRuns: number;
  recommendations: InsightRecommendation[];
  /** Most frequent recommendation; ties go to the lower one (conservative). */
  modalRecommendation: InsightRecommendation | null;
  recommendationExpected: InsightRecommendation[];
  recommendationInExpected: boolean | null;
  /** Sum of the per-criterion medians: the profile's position in the ordering. */
  scoreSum: number | null;
  criteria: CriterionOutcome[];
  alerts: Array<{ rep: number; code: string; message: string }>;
  rationales: Array<{ rep: number; text: string }>;
};

export type QualityAnalysis = {
  profiles: ProfileOutcome[];
  inBand: { hits: number; total: number };
  stable: { hits: number; total: number };
  recommendation: { hits: number; total: number };
  evidenceLocated: { hits: number; total: number };
  /** Pairs of profiles in different tiers, ordered as the tiers say by score sum. */
  ordering: { concordant: number; total: number; discordant: string[] };
};

export function median(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

function modal(values: readonly InsightRecommendation[]): InsightRecommendation | null {
  if (values.length === 0) {
    return null;
  }
  const counts = new Map<InsightRecommendation, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()].sort(
    (a, b) => b[1] - a[1] || RECOMMENDATION_ORDER[a[0]] - RECOMMENDATION_ORDER[b[0]],
  )[0]![0];
}

export function analyzeQuality(input: {
  records: readonly RunRecord[];
  job: QualityJob;
  profiles: readonly QualityProfile[];
  gabarito: Gabarito;
}): QualityAnalysis {
  const outcomes: ProfileOutcome[] = input.profiles.map((profile) => {
    const entry = input.gabarito.profiles.find((item) => item.profileId === profile.id)!;
    const runs = input.records
      .filter((record) => record.profileId === profile.id)
      .sort((a, b) => a.rep - b.rep);
    const valid = runs.filter((record) => record.status === "ok");
    const criteria: CriterionOutcome[] = input.job.criteria.map((criterion) => {
      const expected = entry.criteria.find((item) => item.criterionId === criterion.id)!;
      const range = input.gabarito.bands[expected.band]!;
      const scores = valid.flatMap((record) =>
        record.scores.filter((item) => item.criterionId === criterion.id).map((item) => item.score),
      );
      const middle = median(scores);
      return {
        profileId: profile.id,
        criterionId: criterion.id,
        band: expected.band,
        range,
        scores,
        median: middle,
        inBand: middle === null ? null : middle >= range[0] && middle <= range[1],
        stable: scores.length < 2 ? null : scores.every((score) => score === scores[0]),
        evidence: valid.flatMap((record) =>
          (record.details?.responses ?? [])
            .filter((item) => item.criterionId === criterion.id)
            .map((item) => ({ rep: record.rep, evidence: item.evidence, originalEvidence: item.originalEvidence })),
        ),
      };
    });
    const recommendations = valid.flatMap((record) => (record.recommendation === null ? [] : [record.recommendation]));
    const modalRecommendation = modal(recommendations);
    const medians = criteria.map((item) => item.median);
    return {
      profileId: profile.id,
      role: profile.role,
      tier: entry.tier,
      validRuns: valid.length,
      failedRuns: runs.length - valid.length,
      recommendations,
      modalRecommendation,
      recommendationExpected: entry.expectedRecommendation,
      recommendationInExpected:
        modalRecommendation === null ? null : entry.expectedRecommendation.includes(modalRecommendation),
      scoreSum: medians.some((value) => value === null)
        ? null
        : medians.reduce<number>((sum, value) => sum + value!, 0),
      criteria,
      alerts: valid.flatMap((record) =>
        (record.details?.alerts ?? []).map((alert) => ({ rep: record.rep, code: alert.code, message: alert.message })),
      ),
      rationales: valid.flatMap((record) =>
        record.details === undefined || record.details === null
          ? []
          : [{ rep: record.rep, text: record.details.recommendationRationale }],
      ),
    };
  });

  const allCriteria = outcomes.flatMap((profile) => profile.criteria);
  const count = (values: ReadonlyArray<boolean | null>) => ({
    hits: values.filter((value) => value === true).length,
    total: values.filter((value) => value !== null).length,
  });
  const evidence = allCriteria.flatMap((item) => item.evidence);

  const ordering = { concordant: 0, total: 0, discordant: [] as string[] };
  for (let i = 0; i < outcomes.length; i += 1) {
    for (let j = i + 1; j < outcomes.length; j += 1) {
      const [a, b] = [outcomes[i]!, outcomes[j]!];
      if (a.tier === b.tier || a.scoreSum === null || b.scoreSum === null) {
        continue;
      }
      const [higher, lower] = TIER_RANK[a.tier] < TIER_RANK[b.tier] ? [a, b] : [b, a];
      ordering.total += 1;
      if (higher.scoreSum! > lower.scoreSum!) {
        ordering.concordant += 1;
      } else {
        ordering.discordant.push(
          `${higher.profileId} (${higher.tier}, ${higher.scoreSum}) ≤ ${lower.profileId} (${lower.tier}, ${lower.scoreSum})`,
        );
      }
    }
  }

  return {
    profiles: outcomes,
    inBand: count(allCriteria.map((item) => item.inBand)),
    stable: count(allCriteria.map((item) => item.stable)),
    recommendation: count(outcomes.map((item) => item.recommendationInExpected)),
    evidenceLocated: {
      hits: evidence.filter((item) => item.originalEvidence !== null).length,
      total: evidence.length,
    },
    ordering,
  };
}

function ratio(value: { hits: number; total: number }): string {
  return value.total === 0 ? "—" : `${value.hits}/${value.total}`;
}

function rangeLabel(range: [number, number]): string {
  return range[0] === range[1] ? `${range[0]}` : `${range[0]}–${range[1]}`;
}

function mark(value: boolean | null): string {
  return value === null ? "—" : value ? "sim" : "**não**";
}

function cell(text: string): string {
  return text.replace(/\|/gu, "\\|").replace(/\s*\n\s*/gu, " ");
}

export function formatQualityReport(
  analysis: QualityAnalysis,
  job: QualityJob,
  gabarito: Gabarito,
): string {
  const names = new Map(job.criteria.map((criterion) => [criterion.id, criterion.name]));
  const lines: string[] = [
    "## Síntese",
    "",
    "| Medida | Resultado |",
    "| --- | --- |",
    `| Nota (mediana) dentro da faixa do gabarito | ${ratio(analysis.inBand)} |`,
    `| Recomendação (moda) entre as esperadas | ${ratio(analysis.recommendation)} |`,
    `| Pares de níveis diferentes na ordem esperada (soma das medianas) | ${analysis.ordering.concordant}/${analysis.ordering.total} |`,
    `| Evidências localizadas no texto original | ${ratio(analysis.evidenceLocated)} |`,
    `| Notas iguais nas repetições | ${ratio(analysis.stable)} |`,
    "",
  ];
  if (analysis.ordering.discordant.length > 0) {
    lines.push(`Pares fora de ordem: ${analysis.ordering.discordant.join("; ")}.`, "");
  }
  lines.push(
    "| Currículo | Nível | Notas (mediana) | Soma | Recomendação | Esperada | Execuções válidas |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  );
  for (const profile of analysis.profiles) {
    const medians = profile.criteria.map((item) => `${item.median ?? "—"}`).join(" · ");
    lines.push(
      `| ${profile.profileId} — ${profile.role} | ${profile.tier} | ${medians} | ${profile.scoreSum ?? "—"} | ${
        profile.modalRecommendation === null ? "—" : RECOMMENDATION_LABEL[profile.modalRecommendation]
      } | ${profile.recommendationExpected.map((item) => RECOMMENDATION_LABEL[item]).join(" ou ")} | ${profile.validRuns}${
        profile.failedRuns > 0 ? ` (+${profile.failedRuns} falhas)` : ""
      } |`,
    );
  }
  lines.push("", `Ordem das notas nas colunas: ${job.criteria.map((criterion) => criterion.name).join(" · ")}.`);

  for (const profile of analysis.profiles) {
    const entry = gabarito.profiles.find((item) => item.profileId === profile.profileId)!;
    lines.push(
      "",
      `## ${profile.profileId} — ${profile.role}`,
      "",
      `Recomendações: ${profile.recommendations.map((item) => RECOMMENDATION_LABEL[item]).join(", ") || "—"} (esperada: ${profile.recommendationExpected
        .map((item) => RECOMMENDATION_LABEL[item])
        .join(" ou ")}).`,
      "",
      "| Critério | Faixa esperada | Notas | Na faixa | Estável |",
      "| --- | --- | --- | --- | --- |",
    );
    for (const item of profile.criteria) {
      lines.push(
        `| ${names.get(item.criterionId)} | ${item.band} (${rangeLabel(item.range)}) | ${item.scores.join(", ") || "—"} | ${mark(item.inBand)} | ${mark(item.stable)} |`,
      );
    }
    for (const item of profile.criteria) {
      const expected = entry.criteria.find((criterion) => criterion.criterionId === item.criterionId)!;
      lines.push(
        "",
        `**${names.get(item.criterionId)}.** Gabarito: ${expected.quote === null ? "(ausência)" : `“${cell(expected.quote)}”`} — ${cell(expected.rationale)}`,
      );
      for (const evidence of item.evidence) {
        const located = evidence.originalEvidence === null ? " *(não localizada no original)*" : "";
        lines.push(`- Rep. ${evidence.rep}: “${cell(evidence.evidence)}”${located}`);
      }
    }
    if (profile.alerts.length > 0) {
      lines.push("", "Alertas:");
      for (const alert of profile.alerts) {
        lines.push(`- Rep. ${alert.rep} \`${alert.code}\`: ${cell(alert.message)}`);
      }
    }
    if (profile.rationales.length > 0) {
      lines.push("", "Justificativa da recomendação:");
      for (const rationale of profile.rationales) {
        lines.push(`- Rep. ${rationale.rep}: ${cell(rationale.text)}`);
      }
    }
    lines.push("", "Comentário do autor: _a preencher_ (a evidência sustenta a nota? divergência = erro do modelo, do gabarito ou currículo ambíguo).");
  }
  return lines.join("\n");
}
