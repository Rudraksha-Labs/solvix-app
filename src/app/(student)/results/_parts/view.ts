import { showAllHref, showAllOf, type ShowAll } from "@/components/show-all/address";
import { RESULTS_MODULES, type ResultsSearch } from "@/lib/forms/results";
import type { TestKind } from "@/lib/test-format";
import type { ResultsPage } from "@/modules/results";

import { filterHref, type Filter, type PageModule } from "../../tests/_parts/view";

/**
 * The Results page as the server decided it (ticket 34; decisions 131 and 186): the Module filter,
 * then each Module with its two boxes, Express Mocks and Module Mocks, each with its newest five
 * Results and "Show all" when there are more; and the "Show all" pop-up of every Result of one
 * Module and Test Kind, ten to a page, searched by the Test's title. Pure.
 */

/** How many Results a box shows (decision 186). */
export const BOX_RESULTS = 5;
/** How many Results a page of the "Show all" pop-up shows (decision 186). */
export const SHOW_ALL_RESULTS = 10;

export type Asked = {
  readonly filter: Filter;
  readonly show: ShowAll<PageModule> | null;
};

/** What the address asks for. */
export function askedOf(search: ResultsSearch): Asked {
  return { filter: search.module ?? "all", show: showAllOf(RESULTS_MODULES, search) };
}

/** The Modules shown: every one under "All", else the chosen one. */
export function modulesOf(filter: Filter): readonly PageModule[] {
  return filter === "all" ? RESULTS_MODULES : [filter];
}

export type ResultsBox = ResultsPage & {
  readonly kind: TestKind;
  /** More Results than shown, so "Show all" is offered. */
  readonly more: boolean;
  readonly showHref: string;
};

export type ResultsSection = {
  readonly module: PageModule;
  readonly boxes: readonly [ResultsBox, ResultsBox];
};

export type ResultsShowAll = ShowAll<PageModule> & {
  readonly found: ResultsPage;
  readonly closeHref: string;
  readonly searchHref: string;
  readonly previousHref: string | null;
  readonly nextHref: string | null;
};

export type ResultsView = {
  readonly filter: Filter;
  /** Every Result under the filter. */
  readonly total: number;
  readonly sections: readonly ResultsSection[];
  readonly showAll: ResultsShowAll | null;
  readonly now: Date;
};

export type BoxesRead = ReadonlyMap<PageModule, Readonly<Record<TestKind, ResultsPage>>>;

const base = (filter: Filter): string => filterHref(filter, "/results");

function boxOf(filter: Filter, module: PageModule, kind: TestKind, found: ResultsPage) {
  const showHref = showAllHref(base(filter), { module, kind });
  return { ...found, kind, more: found.total > found.rows.length, showHref };
}

function showAllView(asked: Asked, show: ShowAll<PageModule>, found: ResultsPage): ResultsShowAll {
  const at = (page: number): string => showAllHref(base(asked.filter), show, { ...show, page });
  return {
    ...show,
    page: found.page,
    found,
    closeHref: base(asked.filter),
    searchHref: showAllHref(base(asked.filter), show),
    previousHref: found.page > 1 ? at(found.page - 1) : null,
    nextHref: found.page < found.pages ? at(found.page + 1) : null,
  };
}

/**
 * The view from what was read: each Module's boxes (under "All", only Modules with Results) and
 * the pop-up's page.
 */
export function resultsView(
  asked: Asked,
  read: { readonly boxes: BoxesRead; readonly showAll: ResultsPage | null; readonly now: Date },
): ResultsView {
  const sections = modulesOf(asked.filter).flatMap((module): ResultsSection[] => {
    const found = read.boxes.get(module);
    if (found === undefined) return [];
    if (asked.filter === "all" && found.express.total + found.module.total === 0) return [];
    const boxes = [
      boxOf(asked.filter, module, "express", found.express),
      boxOf(asked.filter, module, "module", found.module),
    ] as const;
    return [{ module, boxes }];
  });
  const total = sections.reduce((sum, item) => sum + item.boxes[0].total + item.boxes[1].total, 0);
  const showAll =
    asked.show === null || read.showAll === null
      ? null
      : showAllView(asked, asked.show, read.showAll);
  return { filter: asked.filter, total, sections, showAll, now: read.now };
}
