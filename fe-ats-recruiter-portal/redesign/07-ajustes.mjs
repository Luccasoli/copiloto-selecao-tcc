// Ajustes pós-merge do redesign: capturas só da área visível (o que cabe na tela),
// em 1366×768 e 1440×900, e 390 px. Uso: node redesign/07-ajustes.mjs <antes|depois>
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BASE, IDS, chromium } from "./lib.mjs";

const fase = process.argv[2] ?? "depois";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "07-ajustes", fase);
const SIZES = [
  { name: "1366", width: 1366, height: 768, dsf: 1 },
  { name: "1440", width: 1440, height: 900, dsf: 1 },
  { name: "390", width: 390, height: 844, dsf: 2 },
];
const shots = [
  { name: "vaga", url: `/jobs/${IDS.openJob}/applications` },
  {
    name: "vaga-selecionada",
    url: `/jobs/${IDS.openJob}/applications`,
    before: async (p) => {
      await p.getByTestId(`kanban-card-${IDS.casey}`).getByRole("button").click();
      await p.waitForTimeout(500);
    },
  },
  { name: "vagas", url: "/jobs" },
  { name: "inscricoes", url: "/applications" },
];

const browser = await chromium.launch();
for (const s of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: s.dsf, locale: "pt-BR" });
  const page = await ctx.newPage();
  for (const shot of shots) {
    await page.goto(BASE + shot.url, { waitUntil: "networkidle" });
    await page.waitForTimeout(700);
    if (shot.before) await shot.before(page);
    await page.screenshot({ path: path.join(OUT, `${shot.name}--${s.name}.png`) });
  }
  await ctx.close();
}
await browser.close();
console.log("ok", fase);
