// Etapa 5a: tela da vaga depois do redesign. Estados (dados, vazio, carregando, erro), seleção,
// e o fluxo do chat (Avaliar → cartão → Auditar → Ver comparação → modo pesquisa → Confirmar).
// Uso: node redesign/05a-tela-vaga.mjs [estados|fluxo] [desktop|mobile] [--confirm] [--video]
import { renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BASE, IDS, WIDTHS, capture, chromium } from "./lib.mjs";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), process.env.OUT_DIR ?? "05a-tela-vaga");
const [mode = "estados", which = "desktop"] = process.argv.slice(2);
const J = IDS.openJob;
const browser = await chromium.launch();

if (mode === "estados") {
  const shots = [
    { name: "10-vaga-inscricoes", url: `/jobs/${J}/applications` },
    { name: "11-vaga-inscricoes-vazio", url: `/jobs/${IDS.closedJob}/applications` },
    { name: "12-vaga-inscricoes-carregando", url: `/jobs/${J}/applications`, state: "loading", pattern: "**/api/v1/applications**" },
    { name: "13-vaga-inscricoes-erro", url: `/jobs/${J}/applications`, state: "error", pattern: "**/api/v1/applications**" },
    {
      name: "14-vaga-inscricao-selecionada",
      url: `/jobs/${J}/applications`,
      before: async (page) => {
        await page.getByTestId(`kanban-card-${IDS.casey}`).getByRole("button").click();
        await page.waitForTimeout(400);
      },
    },
  ];
  for (const shot of shots) console.log((await capture(browser, OUT, shot)).map((f) => path.basename(f)).join("  "));
} else {
  const w = which === "desktop" ? 1440 : 390;
  const tall = process.argv.includes("--video") ? WIDTHS[which] : { ...WIDTHS[which], height: which === "desktop" ? 1500 : 2200 };
  const ctx = await browser.newContext({
    viewport: tall,
    deviceScaleFactor: WIDTHS[which].deviceScaleFactor,
    locale: "pt-BR",
    ...(process.argv.includes("--video") ? { recordVideo: { dir: OUT, size: { width: tall.width, height: tall.height } } } : {}),
  });
  const page = await ctx.newPage();
  const shot = (name) => page.screenshot({ path: path.join(OUT, `${name}--${w}.png`) });
  const pause = (ms = 900) => page.waitForTimeout(ms);
  const t0 = Date.now();
  const log = (m) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] ${m}`);

  await page.goto(`${BASE}/jobs/${J}/applications`, { waitUntil: "networkidle" });
  await pause(1000);
  await page.getByTestId(`kanban-card-${IDS.casey}`).getByRole("button").click();
  await pause();
  log("Avaliar");
  await page.getByTestId("evaluate-chip").click();
  await pause(1200);
  await shot("20-chat-avaliando");
  const insight = page.getByTestId("evaluation-insight-card").last();
  await insight.getByTestId("evaluation-insight-actions").waitFor({ timeout: 600_000 });
  log("cartão");
  await pause(1200);
  await shot("21-chat-cartao");
  await insight.getByTestId("evaluation-insight-details-toggle").click();
  await pause(600);
  await shot("22-chat-cartao-detalhes");
  await insight.getByTestId("evaluation-insight-details-toggle").click();
  await pause(400);
  log("Auditar");
  await page.getByTestId("audit-chip").first().click();
  const audit = page.getByTestId("audit-card").last();
  await audit.waitFor({ timeout: 600_000 });
  await audit.getByTestId("audit-status").filter({ hasNotText: "Auditando" }).waitFor({ timeout: 900_000 });
  log("auditoria");
  await audit.scrollIntoViewIfNeeded();
  await pause(1000);
  await shot("23-chat-auditoria");
  await audit.getByTestId("audit-compare-toggle").click();
  await pause(600);
  await shot("24-chat-auditoria-comparacao");
  // Modo pesquisa pelo menu do recrutador
  await page.getByRole("button", { name: /Recrutador:/ }).click();
  await page.getByRole("switch", { name: "Modo pesquisa (TCC)" }).click();
  await page.keyboard.press("Escape");
  await pause(600);
  await shot("25-chat-modo-pesquisa");
  await page.getByRole("button", { name: /Recrutador:/ }).click();
  await page.getByRole("switch", { name: "Modo pesquisa (TCC)" }).click();
  await page.keyboard.press("Escape");
  if (process.argv.includes("--confirm")) {
    log("Confirmar");
    await insight.getByTestId("evaluation-insight-confirm").click();
    await pause(3000);
    await shot("26-chat-confirmado");
  }
  await pause(1200);
  const video = page.video();
  await ctx.close();
  if (video) renameSync(await video.path(), path.join(OUT, `30-fluxo-chat--${w}.webm`));
  log("fim");
}
await browser.close();
