import { z } from "zod";

/**
 * The band tables (story 243; spec, Marking Reading and Listening): for Reading and for
 * Listening, the correct answers out of 40 that earn each estimated Band Score. A table is a list
 * of rows, the highest band first; a row gives the fewest correct answers for its band, and a
 * score below every row has a band of 0. Bands rise with the score, in half steps. One schema,
 * used by the Settings page, the server action (its form is `bandTablesForm` in `./settings`)
 * and the Settings module. Safe in the browser.
 */

/** The Modules with a band table. */
export const BAND_TABLE_MODULES = ["reading", "listening"] as const;
export type BandTableModule = (typeof BAND_TABLE_MODULES)[number];

/** Out of how many questions a Module Mock is scored. */
export const SCORED_OUT_OF = 40;

/** Every band a row may give, highest first: 9.0 down to 1.0 in half steps. */
export const BAND_STEPS: readonly number[] = Array.from(
  { length: 17 },
  (_, index) => 9 - index / 2,
);

const FROM_WORDS = `Give the correct answers as a whole number from 1 to ${String(SCORED_OUT_OF)}.`;
const BAND_WORDS = "Choose a Band Score from 1.0 to 9.0, in half steps.";

const bandRow = z.strictObject({
  from: z.number(FROM_WORDS).int(FROM_WORDS).min(1, FROM_WORDS).max(SCORED_OUT_OF, FROM_WORDS),
  band: z.number(BAND_WORDS).refine((band) => BAND_STEPS.includes(band), BAND_WORDS),
});

export type BandRow = z.output<typeof bandRow>;
export type BandTable = readonly BandRow[];

/** Each row needs more correct answers and a higher band than the row below it. */
function risingRules(rows: readonly BandRow[], context: z.RefinementCtx): void {
  rows.forEach((row, index) => {
    const below = rows[index + 1];
    if (below === undefined) return;
    if (row.from <= below.from)
      context.addIssue({
        code: "custom",
        path: [index, "from"],
        message: "Each row needs more correct answers than the row below it.",
      });
    if (row.band <= below.band)
      context.addIssue({
        code: "custom",
        path: [index, "band"],
        message: "Bands rise with the score: give this row a higher band than the row below it.",
      });
  });
}

const bandTable = z
  .array(bandRow, "Give the rows of the band table.")
  .min(1, "A band table needs at least one row.")
  .max(BAND_STEPS.length, `A band table has at most ${String(BAND_STEPS.length)} rows.`)
  .superRefine(risingRules);

/** The two band tables (story 243). */
export const bandTablesSetting = z.strictObject({ reading: bandTable, listening: bandTable });

export type BandTablesSetting = z.output<typeof bandTablesSetting>;

/** A band with one decimal: "7.0", "6.5". */
export function bandText(band: number): string {
  return band.toFixed(1);
}

/** The correct answers a row covers: "30 to 32", or "40" alone; the top row reaches 40. */
export function rangeWords(table: BandTable, index: number): string {
  const row = table[index];
  if (row === undefined) return "";
  const above = table[index - 1];
  const to = above === undefined ? SCORED_OUT_OF : above.from - 1;
  return to === row.from ? String(row.from) : `${String(row.from)} to ${String(to)}`;
}
