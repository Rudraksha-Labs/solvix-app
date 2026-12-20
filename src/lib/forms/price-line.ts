/**
 * The price line under how to pay (Payment Methods work, decision 240): the Admin's own words,
 * with `{prices}` where Solvix puts the paid Tiers' names and prices from Tiers, so a price is
 * set in one place only. Safe to import in the browser.
 */

export const PRICE_LINE_MAX = 160;
/** Where the price line takes the paid Tiers' names and prices. */
export const PRICES_MARK = "{prices}";
/** The line a new database starts with, and a value stored before the price line reads with. */
export const PRICE_LINE_START = `Pay the price of the Tier you choose: ${PRICES_MARK}.`;

/**
 * The price line as Students read it: each `{prices}` replaced by `prices` ("Plus Rs 1,500 a
 * month, Max Rs 2,500 a month"); empty when the Admin left the line empty, so no line shows.
 */
export function fillPriceLine(line: string, prices: string): string {
  return line.trim().split(PRICES_MARK).join(prices);
}

/** How long one payment lasts, from the default Premium Period: "a month", "for 3 months". */
export function periodWords(months: number): string {
  return months === 1 ? "a month" : `for ${String(months)} months`;
}
