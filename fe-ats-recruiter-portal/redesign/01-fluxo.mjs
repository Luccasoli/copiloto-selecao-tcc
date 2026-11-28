// Etapa 1: vídeo do fluxo do chat (selecionar → Avaliar → cartão → Auditar → Confirmar)
// e capturas dos cartões. Uso: node redesign/01-fluxo.mjs [desktop|mobile] [--no-confirm] [--cards]
// --cards: sem vídeo; janela alta para o cartão inteiro caber no painel.
import { renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BASE, IDS, WIDTHS, chromium } from "./lib.mjs";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "01-inventario");
const which = process.argv[2] ?? "desktop";
const confirm = !process.argv.includes("--no-confirm");
const w = which === "desktop" ? 1440 : 390;
const cards = process.argv.includes("--cards");
const vp = cards ? { ...WIDTHS[which], height: 2600 } : WIDTHS[which];

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: vp,
  deviceScaleFactor: vp.deviceScaleFactor,
  locale: "pt-BR",
  ...(cards ? {} : { recordVideo: { dir: OUT, size: { width: vp.width, height: vp.height } } }),
});
const page = await ctx.newPage();
const shot = (name, target = page) =>
  target.screenshot({ path: path.join(OUT, `${name}--${w}.png`), ...(target === page ? { fullPage: !cards } : {}) });
const pause = (ms = 900) => page.waitForTimeout(ms);
const t0 = Date.now();
const log = (m) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] ${m}`);

await page.goto(`${BASE}/jobs/${IDS.openJob}/applications`, { waitUntil: "networkidle" });
await pause(1200);

const card = page.getByTestId(`kanban-card-${IDS.casey}`);
await card.scrollIntoViewIfNeeded();
await card.getByText("Usar no chat").click();
await pause();
const panel = page.getByTestId("selection-chat-panel");
await panel.scrollIntoViewIfNeeded();
await pause();

log("Avaliar");
await page.getByTestId("evaluate-chip").click();
await pause(1500);
await shot("70-chat-avaliando");
const insight = page.getByTestId("evaluation-insight-card").last();
await insight.waitFor({ timeout: 600_000 });
await page.getByTestId("selection-chat-busy").waitFor({ state: "detached", timeout: 600_000 });
log("cartão chegou");
await insight.scrollIntoViewIfNeeded();
await pause(1500);
await shot("71-chat-cartao-avaliacao");
await insight.screenshot({ path: path.join(OUT, `72-cartao-avaliacao--${w}.png`) });

log("Auditar");
await page.getByTestId("audit-chip").click();
const audit = page.getByTestId("audit-card").last();
await audit.waitFor({ timeout: 600_000 });
await audit.scrollIntoViewIfNeeded();
await pause(1200);
await audit.screenshot({ path: path.join(OUT, `74a-cartao-auditando--${w}.png`) });
await audit.getByTestId("audit-status").filter({ hasNotText: "Auditando" }).waitFor({ timeout: 900_000 });
log("auditoria chegou");
await audit.scrollIntoViewIfNeeded();
await pause(1500);
await shot("73-chat-cartao-auditoria");
await audit.screenshot({ path: path.join(OUT, `74-cartao-auditoria--${w}.png`) });

if (confirm) {
  log("Confirmar");
  await insight.scrollIntoViewIfNeeded();
  await pause();
  await insight.getByTestId("evaluation-insight-confirm").click();
  await page.waitForTimeout(3000);
  await shot("75-chat-confirmado");
}
await pause(1500);

const video = page.video();
await ctx.close();
await browser.close();
if (video) renameSync(await video.path(), path.join(OUT, `80-fluxo-chat--${w}.webm`));
log("fim");
