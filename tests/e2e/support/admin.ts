import path from "node:path";

import { expect, type Locator, type Page } from "@playwright/test";

import { logIn } from "./accounts";

/** The first Admin, made by the migrate step from sample.env (ticket 08). */
export const FIRST_ADMIN = { email: "admin@solvix.local", password: "local-admin-password" };

/**
 * Where the first Admin's session is kept between runs (gitignored). Not in test-results, which
 * each run empties: logging in on every run would soon spend the account's limit on tries.
 */
export const ADMIN_SESSION = path.join(import.meta.dirname, "../../../playwright/.auth/admin.json");

export async function logInAsFirstAdmin(page: Page): Promise<void> {
  await page.goto("/login");
  await logIn(page, FIRST_ADMIN.email, FIRST_ADMIN.password);
  await expect(page).toHaveURL(/\/admin$/);
}

/** The run's base address as a context option, when there is one. */
export function withBase(baseURL: string | undefined): { baseURL?: string } {
  return baseURL === undefined ? {} : { baseURL };
}

/**
 * Import one Test's .zip on the import page and open the imported Test (ticket 17's page). The
 * file is chosen again until the page has taken it: chosen before the page is ready, the choice
 * is lost and Import sends nothing (seen under load in the full run, ticket 20).
 */
export async function importAndOpenTest(page: Page, name: string, buffer: Buffer): Promise<void> {
  await page.goto("/admin/tests/import");
  const open = page.getByRole("link", { name: "Open the Test" });
  await expect(async () => {
    await page.getByLabel("A .zip, or the files of one Test folder").setInputFiles({
      name,
      mimeType: "application/zip",
      buffer,
    });
    await page.getByRole("button", { name: "Import" }).click();
    await expect(open).toBeVisible({ timeout: 10_000 });
  }).toPass({ timeout: 60_000 });
  await open.click();
  await expect(page).toHaveURL(/\/admin\/tests\/[0-9a-f-]{36}$/);
}

/**
 * On the import page, choose one .zip and import it until `done` shows. The file is chosen again
 * until the page has taken it: chosen before the page is ready, the choice is lost and Import
 * sends nothing ("Choose a .zip … first"), as in importAndOpenTest.
 */
export async function importZip(
  page: Page,
  file: { readonly name: string; readonly buffer: Buffer },
  done: Locator,
): Promise<void> {
  await page.goto("/admin/tests/import");
  await expect(async () => {
    await page.getByLabel("A .zip, or the files of one Test folder").setInputFiles({
      ...file,
      mimeType: "application/zip",
    });
    await page.getByRole("button", { name: "Import" }).click();
    await expect(done).toBeVisible({ timeout: 20_000 });
  }).toPass({ timeout: 90_000 });
}
