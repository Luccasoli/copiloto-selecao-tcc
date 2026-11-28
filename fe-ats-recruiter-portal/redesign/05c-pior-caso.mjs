// Etapa 5c, break-ui: listas com dados extremos injetados nas respostas da API.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BASE, WIDTHS, chromium } from "./lib.mjs";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "05c-listas");
const NAMES = ["Aleksandra Wiśniewska-Kowalczyk", "Bartholomew Fitzgerald-Montgomery III", "Jo", "李小龙", "🌻 Ana Souza", "Maximiliano Augusto Bragança de Albuquerque e Silva Neto"];
const TITLES = ["Pessoa Engenheira de Software Sênior — Plataforma de Pagamentos e Conciliação (Remoto, LATAM)", "QA", "Analista de Dados Pleno (BI, dbt, Looker) — Squad de Crédito para Pequenas e Médias Empresas", "Designer"];
const STATUSES = ["draft", "open", "closed"];
const APP_STATUSES = ["active", "hired", "rejected", "withdrawn"];

const browser = await chromium.launch();
for (const which of ["desktop", "mobile"]) {
  const w = which === "desktop" ? 1440 : 390;
  const ctx = await browser.newContext({ viewport: WIDTHS[which], deviceScaleFactor: WIDTHS[which].deviceScaleFactor, locale: "pt-BR" });
  const page = await ctx.newPage();
  await page.route(/\/api\/v1\/jobs(\?.*)?$/, async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    const tpl = body.data[0];
    body.data = Array.from({ length: 24 }, (_, i) => ({
      ...tpl,
      id: `job-${i}`,
      title: TITLES[i % TITLES.length] + (i >= TITLES.length ? ` ${i}` : ""),
      status: STATUSES[i % 3],
      department: i % 5 === 0 ? undefined : "Engenharia de Plataforma e Infraestrutura Compartilhada",
      applicationCount: i === 1 ? 1 : i * 137,
    }));
    await route.fulfill({ response: res, json: body });
  });
  await page.route(/\/api\/v1\/applications(\?.*)?$/, async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    const tpl = body.data[0];
    body.data = Array.from({ length: 30 }, (_, i) => ({
      ...tpl,
      id: `app-${i}`,
      candidateName: NAMES[i % NAMES.length],
      candidateEmail: `bartholomew.fitzgerald+${i}@northwind-industries-holdings.example.com`,
      jobTitle: TITLES[i % TITLES.length],
      currentStageName: i % 2 ? "Entrevista com a liderança de engenharia de plataforma" : "Triagem",
      status: APP_STATUSES[i % 4],
    }));
    await route.fulfill({ response: res, json: body });
  });
  await page.route(/\/api\/v1\/candidates(\?.*)?$/, async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    const tpl = body.data[0];
    body.data = Array.from({ length: 12 }, (_, i) => ({
      ...tpl,
      id: `cand-${i}`,
      name: NAMES[i % NAMES.length],
      email: `aleksandra.wisniewska-kowalczyk+${i}@northwind-industries-holdings.example.com`,
      applicationCount: i === 0 ? 1 : i * 3,
    }));
    await route.fulfill({ response: res, json: body });
  });
  for (const [name, url] of [["60-pior-vagas", "/jobs"], ["61-pior-inscricoes", "/applications"], ["62-pior-pessoas", "/candidates"]]) {
    await page.goto(BASE + url, { waitUntil: "networkidle" });
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `${name}--${w}.png`), fullPage: false });
  }
  await ctx.close();
}
await browser.close();
console.log("ok");
