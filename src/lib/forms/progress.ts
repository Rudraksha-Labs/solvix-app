import { z } from "zod";

/**
 * The Progress page's address (ticket 36; story 145): the Module, the kind of mock and the period
 * its charts are filtered by, read and checked on the server. Anything else in the address is
 * refused. Safe to import in the browser.
 */

export const PROGRESS_MODULES = ["reading", "listening", "writing"] as const;
export const PROGRESS_KINDS = ["express", "module"] as const;
/** The periods, in days back from today; leaving it out is all time. */
export const PROGRESS_PERIODS = ["7", "30"] as const;

export type ProgressModule = (typeof PROGRESS_MODULES)[number];
export type ProgressKind = (typeof PROGRESS_KINDS)[number];
export type ProgressPeriod = (typeof PROGRESS_PERIODS)[number];

export const progressSearch = z.strictObject({
  module: z.enum(PROGRESS_MODULES).optional(),
  kind: z.enum(PROGRESS_KINDS).optional(),
  period: z.enum(PROGRESS_PERIODS).optional(),
});
export type ProgressSearch = z.output<typeof progressSearch>;

/** The filters the page is drawn with: null where nothing is set. */
export type ProgressFilter = {
  readonly module: ProgressModule | null;
  readonly kind: ProgressKind | null;
  readonly period: ProgressPeriod | null;
};

export const NO_FILTER: ProgressFilter = { module: null, kind: null, period: null };

export function filterOf(search: ProgressSearch): ProgressFilter {
  return {
    module: search.module ?? null,
    kind: search.kind ?? null,
    period: search.period ?? null,
  };
}

/** The address of the Progress page with these filters; what is not set is left out. */
export function progressHref(filter: ProgressFilter): string {
  const params = new URLSearchParams();
  if (filter.module !== null) params.set("module", filter.module);
  if (filter.kind !== null) params.set("kind", filter.kind);
  if (filter.period !== null) params.set("period", filter.period);
  const query = params.toString();
  return query === "" ? "/progress" : `/progress?${query}`;
}

/** Whether any filter is set. */
export function filtered(filter: ProgressFilter): boolean {
  return filter.module !== null || filter.kind !== null || filter.period !== null;
}
