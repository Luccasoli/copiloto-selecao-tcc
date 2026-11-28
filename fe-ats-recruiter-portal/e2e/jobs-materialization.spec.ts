import { expect, test } from "@playwright/test";
import { clickDialogButton, expectToast, uniqueJobTitle } from "./helpers";

/**
 * Seam: browser ↔ Vite proxy ↔ be-ats for Job materialization.
 * Assumes frontend-recruiter + backend up, migrated, seeded (Ada demo actor).
 */
test.describe("Job materialization", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/jobs", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Vagas" })).toBeVisible();
    // Counts hydrate client-side (SSR mismatch); wait until list has settled.
    await expect(page.getByRole("button", { name: /Todas\d+/ })).toBeVisible();
  });

  test("creates a blank Job and opens its workspace", async ({ page }) => {
    const title = uniqueJobTitle("E2E Blank");

    // "Nova vaga" abre um menu: Em branco · A partir de modelo · Com o assistente.
    await page.getByRole("button", { name: "Nova vaga" }).click();
    await page.getByRole("menuitem", { name: /Em branco/ }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByLabel("Título").fill(title);
    await page.getByRole("dialog").getByRole("button", { name: "Criar" }).click();

    await expect(page).toHaveURL(/\/jobs\/[^/]+$/);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expectToast(page, "Vaga criada como rascunho.");
  });

  test("materializes a Job from a Template", async ({ page }) => {
    const title = uniqueJobTitle("E2E FromTpl");

    await page.getByRole("button", { name: "Nova vaga" }).click();
    const fromTpl = page.getByRole("menuitem", { name: /A partir de modelo/ });
    await expect(fromTpl).toBeVisible();
    await fromTpl.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Criar vaga a partir de modelo")).toBeVisible();

    const templateTrigger = dialog.getByRole("combobox");
    await expect(templateTrigger).toBeVisible();
    const triggerText = (await templateTrigger.innerText()).trim();
    if (!triggerText || /Selecione/i.test(triggerText)) {
      await templateTrigger.click();
      await page.getByRole("option").first().click();
    }

    await dialog.getByLabel("Título da vaga").fill(title);
    await clickDialogButton(dialog, "Criar vaga");

    await expect(page).toHaveURL(/\/jobs\/[^/]+$/);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expectToast(page, "Vaga criada a partir do modelo.");
  });

  test("duplicates a Job into a new draft", async ({ page }) => {
    const sourceTitle = uniqueJobTitle("E2E DupSrc");
    const copyTitle = uniqueJobTitle("E2E DupCopy");

    // "Nova vaga" abre um menu: Em branco · A partir de modelo · Com o assistente.
    await page.getByRole("button", { name: "Nova vaga" }).click();
    await page.getByRole("menuitem", { name: /Em branco/ }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByLabel("Título").fill(sourceTitle);
    await page.getByRole("dialog").getByRole("button", { name: "Criar" }).click();
    await expect(page).toHaveURL(/\/jobs\/[^/]+$/);
    await expect(page.getByRole("heading", { name: sourceTitle })).toBeVisible();

    await page.getByRole("button", { name: "Duplicar vaga" }).click();
    const dupDialog = page.getByRole("dialog");
    await expect(dupDialog).toBeVisible();
    await dupDialog.getByLabel("Título da nova vaga").fill(copyTitle);
    await clickDialogButton(dupDialog, "Duplicar");

    await expect(page).toHaveURL(/\/jobs\/[^/]+$/);
    await expect(page.getByRole("heading", { name: copyTitle })).toBeVisible();
    await expectToast(page, "Vaga duplicada.");
  });
});
