import { z } from "zod";

/** The two themes; until a person chooses, the device's setting is followed (story 46). */
export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export const themeSchema = z.enum(THEMES);

/** What a theme switch sends to be remembered. */
export const themeChoice = z.strictObject({ theme: themeSchema });
export type ThemeChoice = z.output<typeof themeChoice>;
