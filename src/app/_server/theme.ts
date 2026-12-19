import "server-only";

import { themeSchema, type Theme } from "@/components/theme/theme";
import { getDatabase } from "@/lib/db";
import { readCookie, setSecureCookie } from "@/lib/security";
import { studentAppearance } from "@/modules/accounts";

import { currentUser } from "./accounts";

/**
 * The theme chosen in this browser (story 46): until a choice, none, and the page is light
 * (owner, 19 December 2026). A Student's choice and their Animations switch are kept on their account (ticket 12,
 * story 22) and win over this browser's, so they apply on every device.
 */
const THEME_COOKIE = "solvix_theme";
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

export async function chosenTheme(): Promise<Theme | null> {
  return readCookie(THEME_COOKIE, themeSchema);
}

export async function rememberTheme(theme: Theme): Promise<void> {
  await setSecureCookie(THEME_COOKIE, theme, ONE_YEAR_SECONDS);
}

export type ShownAppearance = { readonly theme: Theme | null; readonly animations: boolean };

/** How this request's pages look: a Student's own choices, else this browser's theme. */
export async function shownAppearance(): Promise<ShownAppearance> {
  const [inBrowser, user] = await Promise.all([chosenTheme(), currentUser()]);
  if (user?.role !== "student") return { theme: inBrowser, animations: true };
  const kept = await studentAppearance(getDatabase(), user.id);
  return { theme: kept?.theme ?? inBrowser, animations: kept?.animations ?? true };
}
