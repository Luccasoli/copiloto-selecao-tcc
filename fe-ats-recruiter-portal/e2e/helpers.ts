import { expect, type Locator, type Page } from "@playwright/test";

/** Unique synthetic title for Jobs created in e2e (never PII). */
export function uniqueJobTitle(prefix: string): string {
  return `${prefix} ${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

export async function expectToast(page: Page, message: string | RegExp) {
  await expect(page.getByText(message).first()).toBeVisible();
}

export async function clickDialogButton(dialog: Locator, name: string | RegExp) {
  await dialog.getByRole("button", { name }).click();
}
