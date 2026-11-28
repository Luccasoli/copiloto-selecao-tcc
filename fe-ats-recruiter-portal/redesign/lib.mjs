// Helpers de captura do redesign (fora do código de produção).
// Roda no container workspace: node fe-ats-recruiter-portal/redesign/<etapa>.mjs
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
export const { chromium } = require("../node_modules/playwright");

export const BASE = process.env.PORTAL_URL ?? "http://frontend-recruiter:5173";
export const WIDTHS = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1 },
  mobile: { width: 390, height: 844, deviceScaleFactor: 2 },
};

export const IDS = {
  openJob: "10000000-0000-4000-8000-000000000006",
  closedJob: "10000000-0000-4000-8000-000000000015",
  draftJob: "10000000-0000-4000-8000-000000000001",
  template: "10000000-0000-4000-8000-000000000020",
  casey: "10000000-0000-4000-8000-00000000002c",
  morgan: "10000000-0000-4000-8000-00000000002e",
  harper: "10000000-0000-4000-8000-000000000034",
};

/** Atrasa para sempre (estado carregando) ou falha com 500 (estado erro). */
export async function provoke(page, state, pattern = "**/api/v1/**") {
  if (state === "loading") {
    await page.route(pattern, () => new Promise(() => {}));
  } else if (state === "error") {
    await page.route(pattern, (route) =>
      route.fulfill({ status: 500, contentType: "application/json", body: '{"message":"Erro sintético"}' }),
    );
  }
}

export async function settle(page, ms = 600) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(ms);
}

/**
 * Captura uma tela nas larguras pedidas.
 * shot = { name, url, state?, pattern?, before?(page), fullPage? }
 */
export async function capture(browser, outDir, shot, widths = ["desktop", "mobile"]) {
  mkdirSync(outDir, { recursive: true });
  const files = [];
  for (const w of widths) {
    const ctx = await browser.newContext({ viewport: WIDTHS[w], deviceScaleFactor: WIDTHS[w].deviceScaleFactor, locale: "pt-BR" });
    const page = await ctx.newPage();
    if (shot.state) await provoke(page, shot.state, shot.pattern);
    await page.goto(BASE + shot.url, { waitUntil: "domcontentloaded" });
    await settle(page, shot.wait ?? (shot.state === "loading" ? 1500 : shot.state === "error" ? 12000 : 800));
    if (shot.before) await shot.before(page);
    const file = path.join(outDir, `${shot.name}--${w === "desktop" ? 1440 : 390}.png`);
    await page.screenshot({ path: file, fullPage: shot.fullPage ?? true });
    files.push(file);
    await ctx.close();
  }
  return files;
}
