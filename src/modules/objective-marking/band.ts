import type { BandTable } from "@/lib/forms/band-tables";

/**
 * Band conversion (spec, Marking Reading and Listening): the correct answers looked up in a band
 * table, the highest row first; a score below every row is band 0. The table is the one copied
 * into the Attempt when it started, so a later change to the Setting never changes a Result.
 */
export function bandFor(correct: number, table: BandTable): number {
  return table.find((row) => correct >= row.from)?.band ?? 0;
}
