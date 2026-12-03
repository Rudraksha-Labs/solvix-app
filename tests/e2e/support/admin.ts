import path from "node:path";

import { expect, type Page } from "@playwright/test";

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
