// Etapa 5b: detalhe da inscrição. Estados reais e pior caso injetado na resposta da API.
// Uso: node redesign/05b-inscricao.mjs [estados|pior]
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BASE, IDS, WIDTHS, capture, chromium } from "./lib.mjs";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "05b-inscricao");
const mode = process.argv[2] ?? "estados";
const browser = await chromium.launch();

if (mode === "estados") {
  const shots = [
    { name: "40-inscricao-detalhe-ativa", url: `/applications/${IDS.casey}` },
    { name: "41-inscricao-detalhe-contratada", url: `/applications/${IDS.harper}` },
    { name: "45-inscricao-carregando", url: `/applications/${IDS.casey}`, state: "loading", pattern: "**/api/v1/applications/**" },
    { name: "46-inscricao-erro", url: `/applications/${IDS.casey}`, state: "error", pattern: "**/api/v1/applications/**" },
    {
      name: "47-inscricao-dialogo-reprovar",
      url: `/applications/${IDS.casey}`,
      fullPage: false,
      before: async (page) => {
        await page.getByRole("button", { name: "Reprovar" }).click();
        await page.waitForTimeout(400);
      },
    },
  ];
  for (const shot of shots) console.log((await capture(browser, OUT, shot)).map((f) => path.basename(f)).join("  "));
} else {
  const long = (s, n) => Array.from({ length: n }, (_, i) => `${s} ${i + 1}`).join("\n");
  for (const which of ["desktop", "mobile"]) {
    const w = which === "desktop" ? 1440 : 390;
    const ctx = await browser.newContext({ viewport: WIDTHS[which], deviceScaleFactor: WIDTHS[which].deviceScaleFactor, locale: "pt-BR" });
    const page = await ctx.newPage();
    await page.route(`**/api/v1/applications/${IDS.casey}`, async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      const res = await route.fetch();
      const app = await res.json();
      app.resumeSnapshot =
        "Aleksandra Wiśniewska-Kowalczyk — Pessoa Engenheira de Software Sênior\nhttps://www.linkedin.com/in/aleksandra-wisniewska-kowalczyk-engenharia-de-plataforma-pagamentos\n\n" +
        long("• Plataforma de pagamentos — desenhou o serviço de conciliação com consistência eventual e reprocessamento idempotente (≈ 40 mil eventos/s), com SLOs publicados", 14);
      app.screeningAnswers = app.screeningAnswers.map((a) =>
        "text" in a
          ? { ...a, text: "Trabalhei seis anos com TypeScript e Node.js em produção, incluindo serviços de alto volume, filas (Kafka, SQS), Postgres particionado e observabilidade com OpenTelemetry; também conduzi a migração de um monólito." }
          : a,
      );
      const tpl = app.stageTransitions[0];
      app.stageTransitions = Array.from({ length: 12 }, (_, i) => ({
        ...tpl,
        id: `t-${i}`,
        occurredAt: new Date(Date.UTC(2026, 5, 1 + i, 9 + i)).toISOString(),
        actorId: i % 3 === 0 ? "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" : i % 3 === 1 ? tpl.actorId : "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        justification: i === 4 ? "Movida após a conversa com a liderança de engenharia de plataforma, que pediu mais uma rodada focada em operação de serviços em produção (on-call, SLOs, postmortems)." : `Movimentação ${i + 1}.`,
      }));
      await route.fulfill({ response: res, json: app });
    });
    await page.route(`**/api/v1/candidates/*`, async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      const res = await route.fetch();
      const c = await res.json();
      c.name = "Aleksandra Wiśniewska-Kowalczyk";
      c.email = "aleksandra.wisniewska-kowalczyk@northwind-industries-holdings.example.com";
      await route.fulfill({ response: res, json: c });
    });
    await page.goto(`${BASE}/applications/${IDS.casey}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT, `50-pior-caso--${w}.png`), fullPage: true });
    await ctx.close();
    console.log("pior", w);
  }
}
await browser.close();
