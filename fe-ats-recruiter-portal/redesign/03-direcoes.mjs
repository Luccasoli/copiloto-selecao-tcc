// Etapa 3: captura das três direções do protótipo /prototype/vaga.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { IDS, capture, chromium } from "./lib.mjs";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "03-direcoes");
const hideBar = async (page) => {
  await page.addStyleTag({ content: "[data-prototype-switcher]{display:none!important}" });
  await page.waitForTimeout(300);
};

// Janela alta: o painel do chat cresce e o cartão aparece inteiro.
const tall = async (page) => {
  await hideBar(page);
  const { width } = page.viewportSize();
  await page.setViewportSize({ width, height: 1500 });
  await page.waitForTimeout(300);
};

const shots = [];
for (const v of (process.env.VARIANTS ?? "A,B,C,D,E").split(",")) {
  const base = `/prototype/vaga?variant=${v}`;
  shots.push(
    { name: `${v}-1-selecionada`, url: `${base}&sel=${IDS.casey}`, before: hideBar, fullPage: v !== "B" },
    { name: `${v}-2-sem-selecao`, url: base, before: hideBar },
    { name: `${v}-3-carregando`, url: `${base}&estado=carregando`, before: hideBar },
    { name: `${v}-4-erro`, url: `${base}&estado=erro`, before: hideBar },
    { name: `${v}-5-vazio`, url: `${base}&estado=vazio`, before: hideBar },
  );
  if (v === "E")
    shots.push(
      {
        name: "E-6-detalhes",
        url: `${base}&sel=${IDS.casey}`,
        before: async (page) => {
          await hideBar(page);
          await page.getByTestId("proto-details").click();
          await page.waitForTimeout(300);
        },
      },
      { name: "E-8-ia-vagas-nova", url: `${base}&tela=vagas&novo=1`, before: hideBar, fullPage: false },
      { name: "E-9-ia-modelos", url: `${base}&tela=modelos`, before: hideBar },
      { name: "E-10-ia-inscricoes", url: `${base}&tela=inscricoes`, before: hideBar },
      { name: "E-11-ia-pessoas", url: `${base}&tela=pessoas`, before: hideBar },
      { name: "E-12-ia-menu", url: `${base}&tela=inscricoes&menu=1`, before: hideBar, fullPage: false },
      {
        name: "E-13-auditoria-comparacao",
        url: `${base}&sel=${IDS.casey}`,
        before: async (page) => {
          await tall(page);
          await page.getByTestId("proto-compare").click();
          await page.waitForTimeout(300);
        },
      },
      {
        name: "E-14-modo-pesquisa",
        url: `${base}&sel=${IDS.casey}&pesquisa=1`,
        before: tall,
      },
      {
        name: "E-15-menu-recrutador",
        url: `${base}&sel=${IDS.casey}&pesquisa=1&atormenu=1`,
        fullPage: false,
        before: hideBar,
      },
      {
        name: "E-7-mais",
        url: `${base}&sel=${IDS.casey}`,
        fullPage: false,
        before: async (page) => {
          await hideBar(page);
          await page.getByTestId("proto-more").click();
          await page.waitForTimeout(300);
        },
      },
    );
}

const only = process.argv[2];
const browser = await chromium.launch();
for (const shot of shots) {
  if (only && !shot.name.startsWith(only)) continue;
  const files = await capture(browser, OUT, shot);
  console.log(files.map((f) => path.basename(f)).join("  "));
}
await browser.close();
