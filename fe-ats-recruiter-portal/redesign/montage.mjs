// Junta capturas lado a lado com rótulo, numa imagem só (antes/depois, comparação de direções).
// Uso: node redesign/montage.mjs <saida.png> <largura-de-cada-coluna-px> "Rótulo=caminho.png" ...
import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "./lib.mjs";

const [out, colWidth, ...items] = process.argv.slice(2);
const cols = items.map((it) => {
  const i = it.indexOf("=");
  return { label: it.slice(0, i), src: path.resolve(it.slice(i + 1)) };
});
const w = Number(colWidth);
const html = `<!doctype html><style>
  body{margin:0;background:#e9eaec;font:600 15px/1.2 system-ui,sans-serif;color:#111}
  .row{display:flex;gap:16px;padding:16px;align-items:flex-start;width:max-content}
  figure{margin:0;width:${w}px} figcaption{padding:0 2px 8px}
  img{display:block;width:${w}px;border-radius:6px;box-shadow:0 1px 3px rgba(0,0,0,.15)}
</style><div class="row">${cols
  .map(
    (c) =>
      `<figure><figcaption>${c.label}</figcaption><img src="data:image/png;base64,${readFileSync(c.src).toString("base64")}"></figure>`,
  )
  .join("")}</div>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
await page.setContent(html);
await page.waitForLoadState("load");
await page.locator(".row").screenshot({ path: path.resolve(out) });
await browser.close();
console.log(out);
