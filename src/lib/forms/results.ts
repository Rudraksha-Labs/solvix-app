import { z } from "zod";

/**
 * The Results page's address (ticket 34; stories 137, 139 and 270): the Module filter, shared by
 * both boxes, and the page each box is on. Anything else in the address is refused. Safe to
 * import in the browser.
 */

export const RESULTS_MODULES = ["reading", "listening", "writing"] as const;

/** The furthest page anyone could ask for; a page past the end shows the last one. */
export const RESULTS_PAGE_MAX = 10_000;

const pageNumber = z.coerce.number().int().min(1).max(RESULTS_PAGE_MAX).optional();

export const resultsSearch = z.strictObject({
  module: z.enum(RESULTS_MODULES).optional(),
  "express-page": pageNumber,
  "module-page": pageNumber,
});
export type ResultsSearch = z.output<typeof resultsSearch>;
