import "server-only";

import { themeSchema, type Theme } from "@/components/theme/theme";
import { readCookie, setSecureCookie } from "@/lib/security";

/**
 * The theme chosen in this browser (story 46): until a choice, none, and the device's setting is
 * followed. A Student's choice moves to their account with ticket 12.
 */
const THEME_COOKIE = "solvix_theme";
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

export async function chosenTheme(): Promise<Theme | null> {
  return readCookie(THEME_COOKIE, themeSchema);
}

export async function rememberTheme(theme: Theme): Promise<void> {
  await setSecureCookie(THEME_COOKIE, theme, ONE_YEAR_SECONDS);
}
