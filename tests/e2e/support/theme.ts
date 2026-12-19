import type { Page } from "@playwright/test";

const BASE_URL = process.env["PLAYWRIGHT_BASE_URL"] ?? "http://localhost:3000";

/**
 * Draw the next pages in this theme, as if the person had chosen it in this browser (the
 * solvix_theme cookie the root layout reads). The device's own setting no longer changes the
 * theme: every page is light until a person chooses (owner, 19 December 2026). A Student's own
 * choice on their account still wins; the Students these tests make have none.
 */
export async function chooseThemeInBrowser(page: Page, theme: "light" | "dark"): Promise<void> {
  await page.context().addCookies([{ name: "solvix_theme", value: theme, url: BASE_URL }]);
}
