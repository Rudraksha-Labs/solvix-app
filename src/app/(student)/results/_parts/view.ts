import type { TestKind } from "@/lib/test-format";
import type { ResultsPage } from "@/modules/results";

import type { Filter } from "../../tests/_parts/view";

/**
 * The Results page as the server decided it (ticket 34; decision 131): the Module filter, and for
 * each Test Kind its box's page of Results. The filter and each box's page are the page's
 * address, so going back keeps them. Pure.
 */

export type Pages = Readonly<Record<TestKind, number>>;

export type ResultsView = {
  readonly filter: Filter;
  readonly boxes: Readonly<Record<TestKind, ResultsPage>>;
  readonly now: Date;
};

const PAGE_PARAMS: Readonly<Record<TestKind, string>> = {
  express: "express-page",
  module: "module-page",
};

/** The address of the Results page with this filter and these pages; page 1 is left out. */
export function resultsHref(filter: Filter, pages: Pages): string {
  const params = new URLSearchParams();
  if (filter !== "all") params.set("module", filter);
  for (const kind of ["express", "module"] as const)
    if (pages[kind] > 1) params.set(PAGE_PARAMS[kind], String(pages[kind]));
  const query = params.toString();
  return query === "" ? "/results" : `/results?${query}`;
}

/** The address of one box's page, keeping the filter and the other box's page. */
export function boxPageHref(view: ResultsView, kind: TestKind, page: number): string {
  const pages = { express: view.boxes.express.page, module: view.boxes.module.page };
  return resultsHref(view.filter, { ...pages, [kind]: page });
}

/** How many Results there are under the filter, in both boxes. */
export function totalOf(view: ResultsView): number {
  return view.boxes.express.total + view.boxes.module.total;
}
