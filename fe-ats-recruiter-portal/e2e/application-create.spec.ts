import { expect, test } from "@playwright/test";
import { expectToast, uniqueJobTitle } from "./helpers";

/**
 * Seam: browser ↔ Vite proxy ↔ be-ats for Application create.
 * Skips when there is no open Job after the list has loaded.
 */
test.describe("Application create", () => {
  test("creates an Application against an open Job", async ({ page }) => {
    await page.goto("/applications/new", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Nova inscrição" })).toBeVisible();

    const emptyState = page.getByText(/Não há vagas com status/);
    const resumeField = page.getByLabel(/Snapshot do currículo/i);
    await expect(emptyState.or(resumeField)).toBeVisible({ timeout: 20_000 });
    // Allow React Query to replace a transient empty shell with the form.
    if (await emptyState.isVisible()) {
      await resumeField.waitFor({ state: "visible", timeout: 5_000 }).catch(() => undefined);
    }
    if (await emptyState.isVisible() && !(await resumeField.isVisible())) {
      test.skip(true, "No open Jobs in the environment — open a Job before running this e2e.");
    }

    const stamp = Date.now();
    const name = `E2E Candidate ${stamp}`;
    const email = `e2e.candidate.${stamp}@example.test`;

    await page.goto("/candidates", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Pessoas" })).toBeVisible();

    await page.getByRole("button", { name: "Novo candidato" }).click();
    const candDialog = page.getByRole("dialog");
    await expect(candDialog).toBeVisible();
    await candDialog.getByLabel("Nome").fill(name);
    await candDialog.getByLabel("E-mail").fill(email);
    await candDialog.getByRole("button", { name: "Criar" }).click();
    await expect(page.getByText(name).first()).toBeVisible({ timeout: 20_000 });

    await page.goto("/applications/new", { waitUntil: "networkidle" });
    await expect(page.getByLabel(/Snapshot do currículo/i)).toBeVisible();

    const form = page.locator("form");
    const comboboxes = form.getByRole("combobox");
    await expect(comboboxes).toHaveCount(2);
    await comboboxes.nth(0).click();
    await page.getByRole("option").first().click();
    await comboboxes.nth(1).click();
    const candOption = page.getByRole("option", { name: new RegExp(`^${name}`) });
    if ((await candOption.count()) > 0) {
      await candOption.first().click();
    } else {
      await page.getByRole("option").first().click();
    }
    await form.getByLabel(/Snapshot do currículo/i).fill(
      `Synthetic resume snapshot for ${uniqueJobTitle("E2E App")}.`,
    );

    const textareas = page
      .locator("section")
      .filter({ hasText: "Perguntas de triagem" })
      .locator("textarea");
    const count = await textareas.count();
    for (let i = 0; i < count; i++) {
      await textareas.nth(i).fill("Resposta sintética e2e");
    }
    const radios = page.locator('[role="radiogroup"]');
    const radioCount = await radios.count();
    for (let i = 0; i < radioCount; i++) {
      await radios.nth(i).getByRole("radio").first().click();
    }

    const submit = page.getByRole("button", { name: "Criar inscrição" });
    await expect(submit).toBeEnabled({ timeout: 10_000 });
    await submit.click();

    await expect(page).toHaveURL(/\/applications\/[^/]+$/);
    await expectToast(page, /Inscrição criada/);
  });
});
