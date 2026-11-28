// Etapa 4: depois da fundação. Refaz as telas da etapa 1 (OUT_DIR=04-fundacao) e captura
// os menus novos (hambúrguer em 390, menu do recrutador com modo pesquisa).
import path from "node:path";
import { fileURLToPath } from "node:url";
import { capture, chromium } from "./lib.mjs";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "04-fundacao");
const browser = await chromium.launch();
const shots = [
  {
    name: "90-menu-390",
    url: "/applications",
    fullPage: false,
    before: async (page) => {
      await page.getByRole("button", { name: "Abrir menu" }).click();
      await page.waitForTimeout(300);
    },
  },
  {
    name: "91-menu-recrutador",
    url: "/jobs",
    fullPage: false,
    before: async (page) => {
      await page.getByRole("button", { name: /Recrutador:/ }).click();
      await page.waitForTimeout(400);
    },
  },
];
for (const shot of shots) {
  const widths = shot.name === "90-menu-390" ? ["mobile"] : ["desktop", "mobile"];
  console.log((await capture(browser, OUT, shot, widths)).map((f) => path.basename(f)).join("  "));
}
await browser.close();
