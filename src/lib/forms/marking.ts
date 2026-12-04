import { z } from "zod";

import { defineForm } from "@/lib/entry";

/**
 * The AI Marking page's forms (ticket 32; stories 249 and 250): run a failed Marking again, keep
 * a flagged band, or change it with a reason the Student reads. Safe to import in the browser,
 * where the change form is checked first with the same schema.
 */

export const BAND_REASON_MIN = 5;
/** Short enough to reach the Student whole in one notification. */
export const BAND_REASON_MAX = 200;
const REASON_MISSING = "Write why the band changes. The Student will read it.";

/** Every band an Admin may give a task: 0 to 9 in half bands, highest first. */
export const TASK_BANDS: readonly string[] = Array.from({ length: 19 }, (_, index) =>
  (9 - index / 2).toFixed(1),
);

/** One Marking, by its id. */
export const markingIdForm = defineForm(z.strictObject({ markingId: z.uuid() }));

/** Change a flagged Marking's task band, with the reason the Student reads (story 250). */
export const changeBandForm = defineForm(
  z.strictObject({
    markingId: z.uuid(),
    band: z
      .string("Choose the new band.")
      .refine((value) => TASK_BANDS.includes(value), "Choose the new band.")
      .transform(Number),
    reason: z
      .string(REASON_MISSING)
      .trim()
      .min(BAND_REASON_MIN, REASON_MISSING)
      .max(BAND_REASON_MAX, `Use at most ${String(BAND_REASON_MAX)} characters.`)
      .regex(/^[^<>]*$/, "Use words without < or >.")
      .regex(/^[^\p{Cc}]*$/u, "Use plain text on one line."),
  }),
);
