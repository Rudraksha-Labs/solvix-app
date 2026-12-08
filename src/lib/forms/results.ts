import { z } from "zod";

/**
 * The Results page's address (ticket 34; stories 137, 139 and 270; decision 186): the Module
 * filter, and the "Show all" pop-up (`show`, its search `q` and its `page`, read and made safe by
 * `showAllOf`). Anything else in the address is refused. Safe to import in the browser.
 */

export const RESULTS_MODULES = ["reading", "listening", "writing"] as const;

/** The longest search the address may carry; the pop-up keeps its first 100 characters. */
export const RESULTS_QUERY_MAX = 500;

export const resultsSearch = z.strictObject({
  module: z.enum(RESULTS_MODULES).optional(),
  show: z.string().max(40).optional(),
  q: z.string().max(RESULTS_QUERY_MAX).optional(),
  page: z.string().max(12).optional(),
});
export type ResultsSearch = z.output<typeof resultsSearch>;
