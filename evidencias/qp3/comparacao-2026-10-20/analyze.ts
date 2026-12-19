// Análise da QP3 (protocolo-qp3.md §5). Lê as respostas brutas do Jev e do Laya e
// os registros do Gemini na QP1; imprime as medidas e grava analysis.json.
// Uso (no container workspace):
//   npx tsx analyze.ts <dir com raw-jev.jsonl e raw-laya.jsonl> <dir da QP1 do Gemini>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { median } from "/workspace/agent-selection-copilot/src/quality/report.ts";

const [dir, geminiDir] = process.argv.slice(2);
if (!dir || !geminiDir) throw new Error("uso: analyze.ts <dir> <dir da QP1 do Gemini>");
const jsonl = (path: string) =>
  existsSync(path) ? readFileSync(path, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
const gabarito = JSON.parse(readFileSync("/workspace/agent-selection-copilot/fixtures/quality/gabarito.json", "utf8"));
const TIER_RANK: Record<string, number> = { topo: 0, meio: 1, fundo: 2 };
const JEV_PRICE = 0.042 / 1e6;
const GEMINI_PRICE = { input: 0.75 / 1e6, output: 3.75 / 1e6 }; // QP1 §4, consultado em 16/10/2026
const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN);

const probs = (a: any) => [0, 1, 2, 3, 4].map((i) => Number(a.probabilities[String(i)] ?? 0));
const expected = (p: number[]) => p.reduce((s, x, i) => s + (i + 1) * x, 0);
const argmax = (p: number[]) => 1 + p.indexOf(Math.max(...p));

// Notas por instrumento: profileId → criterionId → [nota por repetição].
type Scores = Map<string, Map<string, number[]>>;
const push = (m: Scores, profile: string, criterion: string, score: number) => {
  if (!m.has(profile)) m.set(profile, new Map());
  const byC = m.get(profile)!;
  byC.set(criterion, [...(byC.get(criterion) ?? []), score]);
};

const jev = jsonl(join(dir, "raw-jev.jsonl")).filter((r) => r.status === "ok");
const laya = jsonl(join(dir, "raw-laya.jsonl")).filter((r) => r.status === "ok");
const geminiRuns = jsonl(join(geminiDir, "runs.jsonl")).filter((r) => r.status === "ok" && r.mode === "blind");

const scores: Record<string, Scores> = { gemini: new Map(), jev: new Map(), laya: new Map() };
for (const r of geminiRuns) for (const s of r.scores) push(scores.gemini!, r.profileId, s.criterionId, s.score);
for (const [name, rows] of [["jev", jev.filter((r) => r.phase === "qp1")], ["laya", laya]] as const) {
  for (const r of [...rows].sort((a, b) => a.rep - b.rep)) {
    for (const [criterion, a] of Object.entries<any>(r.answers)) push(scores[name]!, r.profileId, criterion, argmax(probs(a)));
  }
}

function quality(m: Scores) {
  let inBand = 0, stable = 0, total = 0;
  const table: Record<string, Record<string, { scores: number[]; median: number | null; band: number[]; ok: boolean }>> = {};
  const sums: { profileId: string; tier: string; sum: number }[] = [];
  for (const entry of gabarito.profiles) {
    table[entry.profileId] = {};
    let sum = 0;
    for (const c of entry.criteria) {
      const values = m.get(entry.profileId)?.get(c.criterionId) ?? [];
      const med = median(values);
      const band = gabarito.bands[c.band];
      const ok = med !== null && med >= band[0] && med <= band[1];
      total += 1;
      if (ok) inBand += 1;
      if (values.length === 3 && new Set(values).size === 1) stable += 1;
      table[entry.profileId]![c.criterionId] = { scores: values, median: med, band, ok };
      sum += med ?? NaN;
    }
    sums.push({ profileId: entry.profileId, tier: entry.tier, sum });
  }
  let concordant = 0, pairs = 0;
  const discordant: string[] = [];
  for (let i = 0; i < sums.length; i++) for (let j = i + 1; j < sums.length; j++) {
    const a = sums[i]!, b = sums[j]!;
    if (a.tier === b.tier) continue;
    const [hi, lo] = TIER_RANK[a.tier]! < TIER_RANK[b.tier]! ? [a, b] : [b, a];
    pairs += 1;
    if (hi.sum > lo.sum) concordant += 1;
    else discordant.push(`${hi.profileId} (${hi.tier}, ${hi.sum}) ≤ ${lo.profileId} (${lo.tier}, ${lo.sum})`);
  }
  return { inBand, stable, total, ordering: { concordant, pairs, discordant }, table, sums };
}

// Controle de validade do Jev: própria vaga × outra vaga, critério a critério (mesmo pareamento do Laya).
const control = jev.filter((r) => r.phase === "control");
const controlPairs: { profileId: string; own: number; other: number }[] = [];
for (const own of control.filter((r) => r.side === "propria")) {
  const other = control.find((r) => r.side === "outra" && r.profileId === own.profileId);
  if (!other) continue;
  const ownE = Object.values<any>(own.answers).map((a) => expected(probs(a)));
  const otherE = Object.values<any>(other.answers).map((a) => expected(probs(a)));
  ownE.forEach((e, k) => controlPairs.push({ profileId: own.profileId, own: e, other: otherE[k]! }));
}

// Confiança do Jev nos acertos e nos erros de faixa (por resposta).
const jevQuality = quality(scores.jev!);
const conf = { hit: [] as number[], miss: [] as number[] };
for (const r of jev.filter((x) => x.phase === "qp1")) {
  for (const [criterion, a] of Object.entries<any>(r.answers)) {
    const entry = gabarito.profiles.find((p: any) => p.profileId === r.profileId);
    const band = gabarito.bands[entry.criteria.find((c: any) => c.criterionId === criterion).band];
    const s = argmax(probs(a));
    (s >= band[0] && s <= band[1] ? conf.hit : conf.miss).push(a.confidence);
  }
}

// Tempo, tokens e custo por currículo (as três notas).
const roles = readFileSync(join(geminiDir, "roles.csv"), "utf8").trim().split("\n");
const head = roles.shift()!.split(",");
const criterionRows = roles.map((l) => Object.fromEntries(l.split(",").map((v, i) => [head[i], v])))
  .filter((r) => r.node === "criterion" && r.mode === "blind" && r.status === "ok");
const jevQp1 = jev.filter((r) => r.phase === "qp1");
const cost = {
  gemini: {
    criterionLatencyMs: mean(criterionRows.map((r) => Number(r.latencyMs))),
    runLatencyMs: mean(geminiRuns.map((r) => r.latencyMs)),
    criterionTokens: { input: mean(criterionRows.map((r) => Number(r.promptTokens))), output: mean(criterionRows.map((r) => Number(r.completionTokens))) },
    runTokens: { input: mean(geminiRuns.map((r) => r.cost.promptTokens)), output: mean(geminiRuns.map((r) => r.cost.completionTokens)) },
    runUsd: mean(geminiRuns.map((r) => r.cost.promptTokens * GEMINI_PRICE.input + r.cost.completionTokens * GEMINI_PRICE.output)),
  },
  jev: {
    models: [...new Set(jev.map((r) => r.model))],
    evaluationMs: mean(jevQp1.map((r) => r.evaluation_time_ms)),
    wallMs: mean(jevQp1.map((r) => r.wallMs)),
    tokens: { input: mean(jevQp1.map((r) => r.usage.input_tokens)), output: mean(jevQp1.map((r) => r.usage.output_tokens)) },
    usdPerResume: mean(jevQp1.map((r) => r.usage.input_tokens * JEV_PRICE)),
    usdTotal: jev.reduce((s, r) => s + r.usage.input_tokens * JEV_PRICE, 0),
  },
  laya: { wallMs: mean(laya.map((r) => r.wallMs)), loadSeconds: laya[0]?.loadSeconds ?? null, machine: laya[0]?.machine ?? null },
};

const result = {
  control: { concordant: controlPairs.filter((p) => p.own > p.other).length, total: controlPairs.length,
    ownMean: mean(controlPairs.map((p) => p.own)), otherMean: mean(controlPairs.map((p) => p.other)), pairs: controlPairs },
  quality: { gemini: quality(scores.gemini!), jev: jevQuality, laya: quality(scores.laya!) },
  jevConfidence: { hitMean: mean(conf.hit), missMean: mean(conf.miss), hits: conf.hit.length, misses: conf.miss.length },
  cost,
};
writeFileSync(join(dir, "analysis.json"), JSON.stringify(result, null, 2));

const f = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "—");
console.log(`Controle (Jev): própria vaga > outra vaga em ${result.control.concordant}/${result.control.total} pares; média ${f(result.control.ownMean)} × ${f(result.control.otherMean)}`);
for (const name of ["gemini", "jev", "laya"] as const) {
  const q = result.quality[name];
  console.log(`${name}: faixa ${q.inBand}/${q.total}; ordem ${q.ordering.concordant}/${q.ordering.pairs}; estáveis ${q.stable}/${q.total}`);
  for (const p of gabarito.profiles) {
    const row = gabarito.profiles.find((x: any) => x.profileId === p.profileId).criteria
      .map((c: any) => { const t = q.table[p.profileId]![c.criterionId]!; return `${t.median ?? "—"}${t.ok ? "" : "*"}`; }).join(" · ");
    console.log(`  ${p.profileId} ${row}`);
  }
  if (q.ordering.discordant.length) console.log(`  fora de ordem: ${q.ordering.discordant.join("; ")}`);
}
console.log(`Confiança do Jev: acertos ${f(result.jevConfidence.hitMean)} (n=${conf.hit.length}), erros ${f(result.jevConfidence.missMean)} (n=${conf.miss.length})`);
console.log(JSON.stringify(cost, null, 1));
