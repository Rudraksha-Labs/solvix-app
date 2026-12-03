import { z } from "zod";

import { MOCK_KINDS } from "./settings";

/**
 * Extra mocks an Admin gives a Student for the current month (spec, Data: Allowance grant): which
 * kind, how many (a whole number, at least 1), and why. Checked by the Entitlements module before
 * anything is stored; ticket 40's form uses the same schema. Safe to import in the browser.
 */
export const EXTRA_MOCKS_MAX = 100;
export const GRANT_REASON_MAX = 500;

/** Plain words: no markup and no control characters. */
const PLAIN = /^[^<>\p{Cc}]*$/u;

export const extraMocksInput = z.strictObject({
  kind: z.enum(MOCK_KINDS, "Choose the kind of mock."),
  amount: z
    .number("Give a whole number of mocks.")
    .int("Give a whole number of mocks.")
    .min(1, "Give at least 1 mock.")
    .max(EXTRA_MOCKS_MAX, `Give at most ${String(EXTRA_MOCKS_MAX)} mocks at a time.`),
  reason: z
    .string("Say why.")
    .trim()
    .min(1, "Say why.")
    .max(GRANT_REASON_MAX, `Keep the reason to ${String(GRANT_REASON_MAX)} characters.`)
    .regex(PLAIN, "Write the reason in plain words, without < or >."),
});

export type ExtraMocksInput = z.output<typeof extraMocksInput>;
