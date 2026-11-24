import { expect, test } from "@playwright/test";
import { createOpenJobForE2e } from "./helpers";

/**
 * Seam: browser ↔ Vite proxy ↔ be-ats for Access Session + apply + list/detail.
 * Skips when backend cannot create an open Job (stack not ready / seed missing).
 */
test.describe("Candidate portal smoke", () => {
  test("login, apply to open Job, see Application on home and detail", async ({ page }) => {
    const job = await createOpenJobForE2e();
    if (!job) {
      test.skip(true, "Backend unavailable or could not open a Job for e2e setup.");
    }

    const stamp = Date.now();
    const email = `e2e.candidate.${stamp}@example.test`;
    const name = `E2E Candidate ${stamp}`;

    await page.goto(`/entrar?redirectTo=${encodeURIComponent(`/apply/${job!.jobId}`)}`, {
      waitUntil: "networkidle",
    });
    await expect(page.getByRole("heading", { name: "Entrar no portal" })).toBeVisible();

    await page.getByPlaceholder("voce@exemplo.com").fill(email);
    await page.getByRole("button", { name: "Enviar código" }).click();

    const demoBanner = page.getByText("Código de demonstração");
    await expect(demoBanner).toBeVisible({ timeout: 20_000 });
    const code = (await page.locator(".font-mono").first().textContent())?.trim();
    expect(code && code.length > 0).toBe(true);

    await page.getByRole("button", { name: "Já anotei o código — continuar" }).click();
    await expect(page.getByRole("heading", { name: "Confirme seu código" })).toBeVisible();

    await page.getByPlaceholder("Cole o código de acesso").fill(code!);
    await page.getByPlaceholder("Como podemos te chamar?").fill(name);
    await page.getByRole("button", { name: "Entrar" }).click();

    await expect(page).toHaveURL(new RegExp(`/apply/${job!.jobId}`), { timeout: 20_000 });
    await expect(page.getByRole("heading", { name: job!.title })).toBeVisible({
      timeout: 20_000,
    });

    await page
      .getByPlaceholder(/6 anos como engenheira backend/i)
      .fill(`Synthetic resume for ${name}`);

    const screening = page.locator("section").filter({ hasText: "Screening Questions" });
    await expect(screening).toBeVisible();
    const textareas = screening.locator("textarea");
    const textareaCount = await textareas.count();
    for (let i = 0; i < textareaCount; i++) {
      await textareas.nth(i).fill("Resposta sintética e2e");
    }
    const radios = screening.getByRole("radio");
    const radioCount = await radios.count();
    // First option of each single_choice group — page has one group with Yes/No; pick Yes (passing).
    if (radioCount > 0) {
      await radios.first().check();
    }

    await page.getByRole("button", { name: "Enviar Application" }).click();

    await expect(page).toHaveURL(/\/applications\/[^/]+$/, { timeout: 20_000 });
    await expect(page.getByRole("heading", { name: job!.title })).toBeVisible();
    await expect(page.getByText(/Synthetic resume for/)).toBeVisible();

    await page.getByRole("link", { name: "← Minhas Applications" }).click();
    await expect(page.getByRole("heading", { name: "Suas Applications" })).toBeVisible();
    await expect(page.getByText(job!.title).first()).toBeVisible({ timeout: 20_000 });
  });
});
