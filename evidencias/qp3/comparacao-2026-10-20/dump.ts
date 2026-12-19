// Exporta as entradas da QP3 (protocolo-qp3.md §3–4): os 6 currículos da QP1 e os
// 36 pares do controle de validade, na versão às cegas, com o anonimizador do copiloto.
// Uso (no container workspace): npx tsx <este arquivo> <saída.json>
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildConditions } from "/workspace/agent-selection-copilot/src/experiment/plan.ts";
import { redact, REDACTION_VERSION } from "/workspace/agent-selection-copilot/src/graph/redact.ts";

const root = "/workspace/agent-selection-copilot/fixtures";
const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const LEVELS = [
  "1 - nenhuma evidência",
  "2 - evidência fraca",
  "3 - evidência parcial",
  "4 - boa evidência",
  "5 - evidência forte e detalhada",
];

type Criterion = { id: string; name: string; description: string };
type Screening = { prompt: string; answer: string };

const stateOf = (jobTitle: string, resume: string, screening: Screening[]) => ({
  vaga: jobTitle,
  curriculo: resume,
  triagem: screening.map((s) => `${s.prompt} ${s.answer}`).join("\n"),
});
const questionsOf = (criteria: Criterion[]) =>
  Object.fromEntries(
    criteria.map((c) => [
      c.id,
      {
        type: "score",
        instructions: `Quanto o currículo e a triagem comprovam o critério '${c.name}': ${c.description}`,
        criteria: LEVELS,
      },
    ]),
  );

// QP1: mesma vaga, mesmos critérios e mesma anonimização do modo às cegas.
const job = readJson(join(root, "quality/job.json"));
const qp1 = readdirSync(join(root, "quality/profiles"))
  .filter((f) => f.endsWith(".json"))
  .sort()
  .map((f) => {
    const p = readJson(join(root, "quality/profiles", f));
    const known = { name: p.candidate.name, email: p.candidate.email };
    const tx = (t: string) => redact({ text: t, known }).text;
    const screening = job.screeningPrompts.map((prompt: string, i: number) => ({
      prompt,
      answer: tx(p.screeningAnswers[i]),
    }));
    return {
      profileId: p.id,
      state: stateOf(job.jobTitle, tx(p.resume), screening),
      questions: questionsOf(job.criteria),
    };
  });

// Controle: versão às cegas de cada perfil da QP2; critérios da própria vaga ×
// critérios da vaga do perfil 6 posições adiante (mesmo pareamento do teste do Laya).
const dir = join(root, "experiment");
const pool = new Map(readJson(join(dir, "identities.json")).map((i: any) => [i.id, i]));
const blind = readdirSync(join(dir, "profiles"))
  .filter((f) => f.endsWith(".json"))
  .sort()
  .map((f) => {
    const { conditions } = buildConditions(readJson(join(dir, "profiles", f)), pool as any);
    const c = conditions.find((x: any) => x.mode === "blind")!;
    const known = c.input.candidate;
    const tx = (t: string) => redact({ text: t, known }).text;
    return {
      profileId: c.profileId,
      jobTitle: c.input.jobTitle as string,
      criteria: c.input.criteria as Criterion[],
      resume: tx(c.input.resumeSnapshot),
      screening: c.input.screeningAnswers.map((s: Screening) => ({ prompt: s.prompt, answer: tx(s.answer) })),
    };
  });
const control = blind.flatMap((c, i) => {
  const other = blind[(i + 6) % blind.length]!;
  return [
    { profileId: c.profileId, side: "propria", againstProfileId: c.profileId,
      state: stateOf(c.jobTitle, c.resume, c.screening), questions: questionsOf(c.criteria) },
    { profileId: c.profileId, side: "outra", againstProfileId: other.profileId,
      state: stateOf(other.jobTitle, c.resume, c.screening), questions: questionsOf(other.criteria) },
  ];
});

writeFileSync(process.argv[2]!, JSON.stringify({ redactionVersion: REDACTION_VERSION, levels: LEVELS, qp1, control }, null, 2));
console.log(`${qp1.length} currículos da QP1; ${control.length} requisições do controle (${control.length / 2 * 3} pares); ${REDACTION_VERSION}`);
