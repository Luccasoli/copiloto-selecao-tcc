// Etapa 1: captura das telas com dados do seed, nos estados vazio, carregando e erro.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { IDS, capture, chromium } from "./lib.mjs";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), process.env.OUT_DIR ?? "01-inventario");
const J = IDS.openJob;

const shots = [
  // Prioridade: tela da vaga (quadro por etapa + chat)
  { name: "10-vaga-inscricoes", url: `/jobs/${J}/applications` },
  { name: "11-vaga-inscricoes-vazio", url: `/jobs/${IDS.closedJob}/applications` },
  { name: "12-vaga-inscricoes-carregando", url: `/jobs/${J}/applications`, state: "loading", pattern: "**/api/v1/applications**" },
  { name: "13-vaga-inscricoes-erro", url: `/jobs/${J}/applications`, state: "error", pattern: "**/api/v1/applications**" },
  {
    name: "14-vaga-inscricao-selecionada",
    url: `/jobs/${J}/applications`,
    before: async (page) => {
      await page.getByTestId(`kanban-card-${IDS.casey}`).getByText("Usar no chat").click();
      await page.waitForTimeout(400);
    },
  },
  // Vaga: resumo e seção
  { name: "20-vaga-resumo", url: `/jobs/${J}` },
  { name: "21-vaga-secao-basics", url: `/jobs/${J}/basics` },
  { name: "22-vaga-secao-rubrica", url: `/jobs/${J}/evaluation_rubric` },
  { name: "23-vaga-rascunho-resumo", url: `/jobs/${IDS.draftJob}` },
  // Listas
  { name: "30-vagas", url: "/jobs" },
  { name: "31-vagas-carregando", url: "/jobs", state: "loading", pattern: "**/api/v1/jobs**" },
  { name: "32-vagas-erro", url: "/jobs", state: "error", pattern: "**/api/v1/jobs**" },
  { name: "33-candidatos", url: "/candidates" },
  { name: "34-inscricoes", url: "/applications" },
  { name: "35-inscricoes-erro", url: "/applications", state: "error", pattern: "**/api/v1/applications**" },
  // Detalhe da inscrição (dados oficiais)
  { name: "40-inscricao-detalhe-ativa", url: `/applications/${IDS.casey}` },
  { name: "41-inscricao-detalhe-contratada", url: `/applications/${IDS.harper}` },
  { name: "42-inscricao-nova", url: "/applications/new" },
  // Modelos e assistente
  { name: "50-modelos", url: "/job-templates" },
  { name: "51-modelo-resumo", url: `/job-templates/${IDS.template}` },
  { name: "52-modelo-secao", url: `/job-templates/${IDS.template}/basics` },
  { name: "60-assistente", url: "/assistant" },
];

const only = process.argv[2];
const browser = await chromium.launch();
for (const shot of shots) {
  if (only && !shot.name.startsWith(only)) continue;
  const files = await capture(browser, OUT, shot);
  console.log(files.map((f) => path.basename(f)).join("  "));
}
await browser.close();
