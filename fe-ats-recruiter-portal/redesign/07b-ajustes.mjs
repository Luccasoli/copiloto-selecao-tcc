// Ajustes (parte 2): toast, botão Quadro e voltar. Uso: node redesign/07b-ajustes.mjs <antes|depois>
// Cria uma pessoa para provocar o toast de sucesso: restaure o banco depois.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BASE, IDS, chromium } from "./lib.mjs";

const fase = process.argv[2] ?? "depois";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "07-ajustes", fase);
const b = await chromium.launch();
for (const [w, h, dsf] of [[1366, 768, 1], [390, 844, 2]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dsf });
  await p.goto(BASE + "/jobs", { waitUntil: "networkidle" });
  await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(OUT, `vagas--${w}.png`) });
  await p.goto(`${BASE}/jobs/${IDS.openJob}/applications`, { waitUntil: "networkidle" });
  await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(OUT, `inscricoes-topo--${w}.png`), clip: { x: 0, y: 0, width: w, height: Math.min(h, 260) } });
  if (w === 1366) {
    await p.route("**/selection-copilot/**", (r) => r.abort());
    await p.getByRole("button", { name: "Inscritos desta vaga" }).click();
    await p.waitForTimeout(900);
    const t = p.locator("[data-sonner-toast]").first();
    await t.hover();
    await p.waitForTimeout(300);
    await t.screenshot({ path: path.join(OUT, "toast-erro.png") });
    await p.goto(BASE + "/candidates", { waitUntil: "networkidle" });
    await p.getByRole("button", { name: "Novo candidato" }).click();
    await p.getByRole("dialog").getByLabel("Nome").fill(`Toast ${Date.now()}`);
    await p.getByRole("dialog").getByLabel("E-mail").fill(`toast.${Date.now()}@example.test`);
    await p.getByRole("dialog").getByRole("button", { name: "Criar" }).click();
    const ok = p.locator("[data-sonner-toast]").first();
    await ok.waitFor();
    await p.waitForTimeout(500);
    await ok.screenshot({ path: path.join(OUT, "toast-sucesso.png") });
  }
  await p.close();
}
await b.close();
console.log("ok", fase);
