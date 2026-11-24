// Desenha caixas numeradas sobre capturas. Coordenadas em px CSS da captura
// (capturas de 390 px foram feitas com deviceScaleFactor 2: use metade dos pixels da imagem).
// Uso: node redesign/annotate.mjs <spec.json>
import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "./lib.mjs";

const specPath = path.resolve(process.argv[2]);
const dir = path.dirname(specPath);
const specs = JSON.parse(readFileSync(specPath, "utf8"));

const browser = await chromium.launch();
for (const s of specs) {
  const src = path.resolve(dir, s.src);
  const b64 = readFileSync(src).toString("base64");
  const dsf = s.width <= 400 ? 2 : 1;
  const page = await browser.newPage({ viewport: { width: s.width, height: 400 }, deviceScaleFactor: dsf });
  const marks = s.marks
    .map(
      (m) => `<div class="m" style="left:${m.x}px;top:${m.y}px;width:${m.w}px;height:${m.h}px">
        <span>${m.n}</span></div>`,
    )
    .join("");
  await page.setContent(`<!doctype html><style>
    body{margin:0} .wrap{position:relative;width:${s.width}px}
    img{display:block;width:${s.width}px}
    .m{position:absolute;border:2px solid #e11d48;border-radius:6px;box-shadow:0 0 0 2px rgba(255,255,255,.7)}
    .m span{position:absolute;top:-11px;left:-11px;min-width:22px;height:22px;padding:0 4px;box-sizing:border-box;border-radius:11px;
      background:#e11d48;color:#fff;font:600 13px/22px system-ui,sans-serif;text-align:center}
  </style><div class="wrap"><img src="data:image/png;base64,${b64}">${marks}</div>`);
  await page.waitForLoadState("load");
  await page.locator(".wrap").screenshot({ path: path.resolve(dir, s.out) });
  await page.close();
  console.log(s.out);
}
await browser.close();
