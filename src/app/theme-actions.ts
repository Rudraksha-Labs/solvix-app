"use server";

import { themeChoice } from "@/components/theme/theme";
import { defineAction } from "@/lib/entry/server";

import { rememberTheme } from "./_server/theme";

/**
 * Remember the light or dark choice in this browser (story 46; design system 10.18), in a
 * secure, HTTP-only cookie the root layout reads, so the next page is drawn in it at once.
 */
export const chooseTheme = defineAction(themeChoice, async ({ theme }, { logger }) => {
  await rememberTheme(theme);
  logger.info("theme chosen");
  return { theme };
});
