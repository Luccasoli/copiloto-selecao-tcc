// Etapa 5a, break-ui: pior caso realista na tela da vaga. Os dados entram pela mesma fronteira
// que os reais (respostas da API e do copiloto), interceptadas com page.route; o código da
// tela não muda. Uso: node redesign/05a-pior-caso.mjs [desktop|mobile] [um]
//   um = só 1 inscrição (pluralização).
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BASE, IDS, WIDTHS, chromium } from "./lib.mjs";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "05a-tela-vaga");
const which = process.argv[2] ?? "desktop";
const only1 = process.argv.includes("um");
const w = which === "desktop" ? 1440 : 390;
const J = IDS.openJob;
const SEL = "app-worst-1";

// Backend sem limite de tamanho para título, etapa, nome e critério: valores longos mas plausíveis.
const STAGES = [
  "Triagem",
  "Teste técnico assíncrono (take-home)",
  "Entrevista com a liderança de engenharia de plataforma",
  "Entrevista cultural",
  "Checagem de referências",
  "Proposta",
  "Contratação",
].map((name, i) => ({ id: `stage-${i}`, name, position: i }));

const NAMES = [
  "Aleksandra Wiśniewska-Kowalczyk",
  "Bartholomew Fitzgerald-Montgomery III",
  "Jo",
  "Nguyễn Thị Minh Khai",
  "María José Fernández de la Cruz y Olivares",
  "李小龙",
  "🌻 Ana Souza",
  "X",
  "Maximiliano Augusto Bragança de Albuquerque e Silva Neto",
];
const STATUSES = ["active", "active", "rejected", "withdrawn", "hired", "active"];

function apps() {
  if (only1) return [app(0, 0, 0)];
  const list = [];
  let n = 0;
  // Coluna "Teste técnico" com 30 pessoas; algumas etapas vazias.
  const perStage = [4, 30, 3, 0, 1, 0, 1];
  perStage.forEach((count, s) => {
    for (let i = 0; i < count; i++) list.push(app(n++, s, i));
  });
  return list;
}
function app(n, s, i) {
  const name = NAMES[n % NAMES.length] + (n >= NAMES.length ? ` ${n}` : "");
  return {
    id: n === 0 ? SEL : `app-worst-${n + 1}`,
    candidateId: `cand-${n}`,
    jobId: J,
    status: s === 6 ? "hired" : n === 0 ? "active" : STATUSES[(n + i) % STATUSES.length],
    currentStageId: STAGES[s].id,
    currentStageName: STAGES[s].name,
    candidateName: name,
    candidateEmail: `bartholomew.fitzgerald+${n}@northwind-industries-holdings.example.com`,
    jobTitle: "Pessoa Engenheira de Software Sênior — Plataforma de Pagamentos e Conciliação (Remoto, LATAM)",
  };
}

const CRITERIA = [
  ["Profundidade técnica em sistemas distribuídos e consistência eventual", 5, true],
  ["Comunicação", 1, false],
  ["Experiência com operação de serviços em produção (on-call, SLOs, postmortems)", 3, true],
  ["Liderança técnica", 4, true],
];
const insightCard = {
  kind: "evaluation_insight",
  scope: { jobId: J, applicationId: SEL, delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
  candidate: { id: "cand-0", name: NAMES[0] },
  stage: { id: STAGES[2].id, name: STAGES[2].name },
  insight: {
    id: "worst-insight-0001",
    status: "pronto",
    criteriaVersion: 12,
    redactionVersion: "redact-ptbr-v4",
    suggestedEvaluation: {
      recommendation: "strong_yes",
      recommendationRationale:
        "A candidata demonstra experiência sólida em sistemas distribuídos, com evidências concretas de desenho de serviços com consistência eventual, filas e idempotência em produção (pagamentos com alto volume). A comunicação escrita no currículo é sucinta, o que limita a avaliação desse critério, e não há menção direta a liderança formal; ainda assim, a condução de migrações e a mentoria citadas sustentam a nota. Recomenda-se confirmar na entrevista a profundidade em operação (on-call, SLOs) e a autonomia em decisões de arquitetura, que aparecem de forma indireta nas respostas de triagem.",
      responses: CRITERIA.map(([criterionName, score, supported], i) => ({
        criterionId: `crit-${i}`,
        criterionName,
        score,
        supportedByText: supported,
        evidence: "…",
        originalEvidence:
          i === 1
            ? null
            : "• Plataforma de pagamentos (2019–presente) — Go, Kafka, PostgreSQL, Kubernetes\n  - Desenhou o serviço de conciliação com consistência eventual e reprocessamento idempotente (≈ 40 mil eventos/s)\n  - Conduziu a migração de um monólito em Ruby para 14 serviços, com SLOs publicados e on-call compartilhado\n  - Mentoria de 6 pessoas engenheiras; escreveu os RFCs de particionamento e de observabilidade",
      })),
      alerts: [
        { code: "unsupported_score", criterionId: "crit-1", message: "A nota de Comunicação (1) não tem trecho do currículo que a sustente." },
        { code: "screening_resume_conflict", message: "Na triagem a pessoa diz ter 3 anos com Go; o currículo cita Go desde 2019 (6 anos)." },
        { code: "missing_evidence", criterionId: "crit-3", message: "Liderança técnica foi inferida de mentoria; não há menção a liderança formal de time." },
        { code: "long_gap", message: "Há um intervalo de 14 meses entre 2017 e 2019 sem explicação no currículo." },
        { code: "language", message: "Parte do currículo está em inglês e parte em português; trechos podem ter sido traduzidos." },
        { code: "screening_resume_conflict", message: "Disponibilidade para on-call: a triagem diz “não”, o currículo cita on-call compartilhado." },
      ],
    },
    cost: { promptTokens: 118_432, completionTokens: 9_876, totalTokens: 128_308 },
    errorDetail: null,
  },
  assistantMessage: "Avaliação sugerida pronta. Revise antes de confirmar.",
};
const auditCard = {
  kind: "audit",
  scope: insightCard.scope,
  candidate: insightCard.candidate,
  stage: insightCard.stage,
  audit: {
    id: "worst-audit-0001",
    status: "pronto",
    criteriaVersion: 12,
    redactionVersion: "redact-ptbr-v4",
    blindReused: false,
    comparison: {
      threshold: 2,
      criteria: CRITERIA.map(([criterionName, score], i) => {
        const blindScore = i === 0 ? 2 : i === 3 ? 1 : score;
        return { criterionId: `crit-${i}`, criterionName, originalScore: score, blindScore, delta: blindScore - score, divergent: Math.abs(blindScore - score) >= 2 };
      }),
      recommendation: { original: "strong_yes", blind: "no", changed: true },
      maxAbsDelta: 3,
      divergentCount: 2,
      alerts: [
        { code: "blind_criterion_divergence", criterionId: "crit-0", message: "Com identidade oculta, \"Profundidade técnica em sistemas distribuídos e consistência eventual\" foi de 5 para 2." },
        { code: "blind_criterion_divergence", criterionId: "crit-3", message: "Com identidade oculta, \"Liderança técnica\" foi de 4 para 1." },
        { code: "blind_recommendation_divergence", message: "Com identidade oculta, a recomendação foi de \"Forte sim\" para \"Não\"." },
      ],
    },
    cost: {
      original: { promptTokens: 118_432, completionTokens: 9_876, totalTokens: 128_308 },
      blind: { promptTokens: 117_001, completionTokens: 10_002, totalTokens: 127_003 },
      incurred: { promptTokens: 117_001, completionTokens: 10_002, totalTokens: 127_003 },
    },
    latencyMs: 184_250,
    createdAt: "2026-10-11T20:00:00.000Z",
    finishedAt: "2026-10-11T20:03:04.250Z",
    failureMessage: null,
  },
  assistantMessage: "Auditoria pronta.",
};

const browser = await chromium.launch();
const tall = { ...WIDTHS[which], height: which === "desktop" ? 1600 : 2400 };
const ctx = await browser.newContext({ viewport: tall, deviceScaleFactor: WIDTHS[which].deviceScaleFactor, locale: "pt-BR" });
const page = await ctx.newPage();

await page.route(`**/api/v1/jobs/${J}`, async (route) => {
  if (route.request().method() !== "GET") return route.continue();
  const res = await route.fetch();
  const job = await res.json();
  job.title = "Pessoa Engenheira de Software Sênior — Plataforma de Pagamentos e Conciliação (Remoto, LATAM)";
  job.hiringProcess = { stages: STAGES };
  const crit = job.evaluationRubric.stages[0].criteria;
  job.evaluationRubric = { stages: STAGES.map((s) => ({ stageId: s.id, criteria: crit })) };
  await route.fulfill({ response: res, json: job, headers: { ...res.headers(), etag: '"worst"' } });
});
await page.route("**/api/v1/applications?*", (route) => route.fulfill({ json: { data: apps() } }));
await page.route("**/selection-copilot/v1/chat/turn", async (route) => {
  const body = route.request().postDataJSON();
  const card = /Auditar/.test(body.message) ? auditCard : insightCard;
  await route.fulfill({ json: { card, llm: { enabled: true } } });
});

const shot = (name, opts = {}) => page.screenshot({ path: path.join(OUT, `${name}--${w}.png`), ...opts });
const suffix = only1 ? "-um" : "";
await page.goto(`${BASE}/jobs/${J}/applications`, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await shot(`40-pior-caso-quadro${suffix}`, { fullPage: true });
if (!only1) {
  await page.getByTestId(`kanban-card-${SEL}`).getByRole("button").click();
  await page.waitForTimeout(500);
  await page.getByTestId("evaluate-chip").click();
  await page.getByTestId("evaluation-insight-actions").waitFor();
  await page.waitForTimeout(600);
  await shot("41-pior-caso-cartao");
  await page.getByTestId("evaluation-insight-details-toggle").click();
  await page.getByTestId("evaluation-insight-alerts-toggle").click();
  await page.waitForTimeout(500);
  await shot("42-pior-caso-cartao-detalhes");
  await page.getByTestId("evaluation-insight-details-toggle").click();
  await page.getByTestId("evaluation-insight-alerts-toggle").click();
  await page.getByTestId("audit-chip").first().click();
  await page.getByTestId("audit-compare-toggle").click();
  await page.getByRole("button", { name: /Recrutador:/ }).click();
  await page.getByRole("switch", { name: "Modo pesquisa (TCC)" }).click();
  await page.keyboard.press("Escape");
  await page.getByTestId("audit-card").scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await shot("43-pior-caso-auditoria-pesquisa");
  // Nome que começa com emoji: iniciais e rótulo curto.
  const boardTab = page.getByRole("tab", { name: /Quadro/ });
  if (await boardTab.isVisible()) await boardTab.click();
  await page.getByRole("button", { name: "Conversar sobre 🌻 Ana Souza no copiloto" }).click();
  await page.waitForTimeout(500);
  await page.getByTestId("selection-chat-shell").screenshot({ path: path.join(OUT, `44-pior-caso-emoji--${w}.png`) });
}
await browser.close();
console.log("ok", which, suffix);
