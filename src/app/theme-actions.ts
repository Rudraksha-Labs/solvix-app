"use server";

import { themeChoice } from "@/components/theme/theme";
import { getDatabase } from "@/lib/db";
import { defineAction } from "@/lib/entry/server";
import { saveTheme } from "@/modules/accounts";

import { currentUser } from "./_server/accounts";
import { rememberTheme } from "./_server/theme";

/**
 * Remember the light or dark choice (story 46; design system 10.18): in this browser, in a
 * secure, HTTP-only cookie the root layout reads, so the next page is drawn in it at once; and for
 * a Student on their account too, so it is applied on every device (ticket 12, story 22).
 */
export const chooseTheme = defineAction(themeChoice, async ({ theme }, { logger }) => {
  await rememberTheme(theme);
  const user = await currentUser();
  const onAccount = user?.role === "student";
  if (onAccount) await saveTheme(getDatabase(), user.id, { theme });
  logger.info("theme chosen", { onAccount });
  return { theme };
});
