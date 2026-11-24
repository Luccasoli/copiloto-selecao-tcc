import { expect, test } from "@playwright/test";
import {
  createOpenJobForE2e,
  ORIGINAL_CHOICE_PROMPT,
  ORIGINAL_FREE_TEXT_PROMPT,
  OPTION_YES,
  remintCandidateFormForE2e,
} from "./helpers";

/**
 * Seam: after apply, Candidate Form remint must not erase readable screening answers
 * (prompt + option label snapshot from be-ats).
 */
test.describe("Screening answer snapshot", () => {
  test("detail shows prompt and Yes label after Candidate Form remint", async ({ page }) => {
    const job = await createOpenJobForE2e();
    if (!job) {
      test.skip(true, "Backend unavailable or could not open a Job for e2e setup.");
    }

    const stamp = Date.now();
    const email = `e2e.snapshot.${stamp}@example.test`;
    const name = `E2E Snapshot ${stamp}`;
    const freeTextAnswer = `Snapshot free-text ${stamp}`;

    await page.goto(`/entrar?redirectTo=${encodeURIComponent(`/apply/${job!.jobId}`)}`, {
      waitUntil: "networkidle",
    });
    await page.getByPlaceholder("voce@exemplo.com").fill(email);
    await page.getByRole("button", { name: "Enviar código" }).click();

    const demoBanner = page.getByText("Código de demonstração");
    await expect(demoBanner).toBeVisible({ timeout: 20_000 });
    const code = (await page.locator(".font-mono").first().textContent())?.trim();
    expect(code && code.length > 0).toBe(true);

    await page.getByRole("button", { name: "Já anotei o código — continuar" }).click();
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
    await screening.locator("textarea").first().fill(freeTextAnswer);
    await screening.getByRole("radio").first().check();

    await page.getByRole("button", { name: "Enviar Application" }).click();
    await expect(page).toHaveURL(/\/applications\/[^/]+$/, { timeout: 20_000 });

    const reminted = await remintCandidateFormForE2e(job!.jobId);
    expect(reminted).toBe(true);

    await page.reload({ waitUntil: "networkidle" });

    const answers = page.locator("section").filter({ hasText: "Screening Answers" });
    await expect(answers.getByText(ORIGINAL_FREE_TEXT_PROMPT)).toBeVisible();
    await expect(answers.getByText(freeTextAnswer)).toBeVisible();
    await expect(answers.getByText(ORIGINAL_CHOICE_PROMPT)).toBeVisible();
    await expect(answers.getByText("Yes", { exact: true })).toBeVisible();
    await expect(answers.getByText(OPTION_YES)).toHaveCount(0);
    await expect(
      answers.getByText("Edited free-text prompt (should not appear on old Application)"),
    ).toHaveCount(0);
    await expect(answers.getByText("Absolutely")).toHaveCount(0);
  });
});
