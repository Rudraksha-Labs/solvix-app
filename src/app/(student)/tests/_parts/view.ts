import { z } from "zod";

import {
  matchesQuery,
  pageOf,
  showAllHref,
  showAllOf,
  type RawShowAll,
  type ShowAll,
} from "@/components/show-all/address";
import type { TestKind, TestModule } from "@/lib/test-format";
import type { KindOffer } from "@/modules/entitlements";
import type { IndexedTest, ListedTest } from "@/modules/question-bank";
import type { Taken } from "@/modules/results";

/**
 * What the Tests page shows (ticket 24; stories 60 to 69; decisions 110, 121 to 124, 184 and 186),
 * worked out on the server from the published Tests, this Student's own Results and openings,
 * and what Entitlements offers. Pure, so it is tested on its own.
 *
 * In two steps, so only the Tests shown are read in full: `testsPlan` chooses them from the light
 * index (each Module's two boxes, Express Mocks and Module Mocks, Tests not taken first, at most
 * two under "All" and four under one Module; and the "Show all" pop-up's page, searched by
 * title); `testsView` makes their cards from their details.
 */

/** The Modules with Tests on this page; Speaking is "Coming soon" (story 68). */
export const PAGE_MODULES = ["reading", "listening", "writing"] as const;
export type PageModule = (typeof PAGE_MODULES)[number];
export type Filter = "all" | PageModule;

/** How many Tests a box shows (decision 186): fewer under "All", where every Module is shown. */
export const BOX_SIZE: Readonly<Record<"all" | "one", number>> = { all: 2, one: 4 };
/** How many Tests a page of the "Show all" pop-up shows (decision 186). */
export const SHOW_ALL_SIZE = 12;

/** The filter from the page's address; anything else is "All". */
export function filterOf(value: unknown): Filter {
  const parsed = z.enum(PAGE_MODULES).safeParse(value);
  return parsed.success ? parsed.data : "all";
}

/** The "Show all" pop-up the address asks for, or null. */
export function showOf(raw: RawShowAll): ShowAll<PageModule> | null {
  return showAllOf(PAGE_MODULES, raw);
}

/** The Tests page's own address for a filter. */
export function filterHref(filter: Filter, base = "/tests"): string {
  return filter === "all" ? base : `${base}?module=${filter}`;
}

const isPageModule = (module: TestModule): module is PageModule =>
  PAGE_MODULES.some((item) => item === module);

/** Tests not taken first, then those taken before, each in the Question Bank's order. */
function offeredOrder(
  tests: readonly IndexedTest[],
  taken: ReadonlyMap<string, Taken>,
): readonly IndexedTest[] {
  return [
    ...tests.filter((test) => !taken.has(test.id)),
    ...tests.filter((test) => taken.has(test.id)),
  ];
}

export type PlanInput = {
  readonly filter: Filter;
  readonly show: ShowAll<PageModule> | null;
  readonly index: readonly IndexedTest[];
  readonly taken: ReadonlyMap<string, Taken>;
};

export type BoxPlan = {
  readonly kind: TestKind;
  readonly count: number;
  readonly ids: readonly string[];
  /** More Tests than shown, so "Show all" is offered. */
  readonly more: boolean;
  readonly allTaken: boolean;
};

export type SectionPlan = {
  readonly module: PageModule;
  readonly boxes: readonly [BoxPlan, BoxPlan];
};

export type ShowAllPlan = {
  readonly module: PageModule;
  readonly kind: TestKind;
  readonly query: string;
  readonly page: number;
  readonly pages: number;
  readonly total: number;
  readonly ids: readonly string[];
};

export type TestsPlan = {
  readonly filter: Filter;
  readonly sections: readonly SectionPlan[];
  readonly showAll: ShowAllPlan | null;
  /** Every Test whose details the page needs. */
  readonly ids: readonly string[];
};

const ofKind = (input: PlanInput, module: PageModule, kind: TestKind) =>
  offeredOrder(
    input.index.filter((test) => test.module === module && test.kind === kind),
    input.taken,
  );

function boxPlan(input: PlanInput, module: PageModule, kind: TestKind): BoxPlan {
  const tests = ofKind(input, module, kind);
  const size = BOX_SIZE[input.filter === "all" ? "all" : "one"];
  return {
    kind,
    count: tests.length,
    ids: tests.slice(0, size).map((test) => test.id),
    more: tests.length > size,
    allTaken: tests.length > 0 && tests.every((test) => input.taken.has(test.id)),
  };
}

function showAllPlan(input: PlanInput, show: ShowAll<PageModule>): ShowAllPlan {
  const found = ofKind(input, show.module, show.kind).filter((test) =>
    matchesQuery(test.title, show.query),
  );
  const page = pageOf(found, show.page, SHOW_ALL_SIZE);
  const ids = page.items.map((test) => test.id);
  return { ...show, page: page.page, pages: page.pages, total: page.total, ids };
}

export function testsPlan(input: PlanInput): TestsPlan {
  const modules = input.filter === "all" ? PAGE_MODULES : [input.filter];
  const sections = modules.map((module): SectionPlan => ({
    module,
    boxes: [boxPlan(input, module, "express"), boxPlan(input, module, "module")],
  }));
  const showAll = input.show === null ? null : showAllPlan(input, input.show);
  const ids = [
    ...sections.flatMap((section) => section.boxes.flatMap((box) => box.ids)),
    ...(showAll?.ids ?? []),
  ];
  return { filter: input.filter, sections, showAll, ids: [...new Set(ids)] };
}

/** What a card offers: what Entitlements says, or "Coming soon" where the screen is not built. */
export type CardOffer = KindOffer | { readonly state: "later" };

export type TestCardView = Omit<ListedTest, "module"> & {
  readonly module: PageModule;
  readonly taken: Taken | null;
  /** Never opened and never taken by this Student (decision 184). */
  readonly isNew: boolean;
  readonly offer: CardOffer;
  /** Where the card goes: the start page (keeping the filter), or the Tiers page when locked. */
  readonly href: string | null;
};

export type KindBox = Omit<BoxPlan, "ids"> & {
  readonly cards: readonly TestCardView[];
  /** The "Show all" pop-up's address for this box. */
  readonly showHref: string;
};

export type ModuleSection = {
  readonly module: PageModule;
  readonly boxes: readonly [KindBox, KindBox];
};

export type ShowAllView = Omit<ShowAllPlan, "ids"> & {
  readonly cards: readonly TestCardView[];
  readonly closeHref: string;
  readonly searchHref: string;
  readonly previousHref: string | null;
  readonly nextHref: string | null;
};

export type TestsView = {
  readonly filter: Filter;
  readonly sections: readonly ModuleSection[];
  readonly showAll: ShowAllView | null;
};

export type CardInput = {
  readonly filter: Filter;
  readonly details: ReadonlyMap<string, ListedTest>;
  readonly taken: ReadonlyMap<string, Taken>;
  /** The Tests this Student has opened (decision 184). */
  readonly opened: ReadonlySet<string>;
  readonly offers: Readonly<Record<TestKind, KindOffer>>;
  /** Whether a Module's test screen is built. */
  readonly takeable: (module: TestModule) => boolean;
};

function hrefOf(test: ListedTest, offer: CardOffer, filter: Filter): string | null {
  if (offer.state === "later") return null;
  if (offer.state === "locked") return "/tiers";
  return filter === "all" ? `/tests/${test.id}` : `/tests/${test.id}?from=${filter}`;
}

function cardOf(test: ListedTest & { module: PageModule }, input: CardInput): TestCardView {
  const offer: CardOffer = input.takeable(test.module)
    ? input.offers[test.kind]
    : { state: "later" };
  const taken = input.taken.get(test.id) ?? null;
  return {
    ...test,
    taken,
    isNew: taken === null && !input.opened.has(test.id),
    offer,
    href: hrefOf(test, offer, input.filter),
  };
}

/** The cards of these Tests, in this order; a Test without details (not published) is left out. */
function cardsOf(ids: readonly string[], input: CardInput): readonly TestCardView[] {
  return ids.flatMap((id) => {
    const test = input.details.get(id);
    if (test === undefined || !isPageModule(test.module)) return [];
    return [cardOf({ ...test, module: test.module }, input)];
  });
}

function kindBox(box: BoxPlan, module: PageModule, input: CardInput): KindBox {
  const { ids, ...rest } = box;
  const showHref = showAllHref(filterHref(input.filter), { module, kind: box.kind });
  return { ...rest, cards: cardsOf(ids, input), showHref };
}

/**
 * The pop-up's page. A search is matched again against each card's published title: the index's
 * title is the newest, even an unpublished change's, which must never find a Test (security
 * review, 8 December 2026).
 */
function showAllView(plan: ShowAllPlan, input: CardInput): ShowAllView {
  const { ids, ...rest } = plan;
  const base = filterHref(input.filter);
  const at = (page: number): string => showAllHref(base, plan, { query: plan.query, page });
  return {
    ...rest,
    cards: cardsOf(ids, input).filter((card) => matchesQuery(card.title, plan.query)),
    closeHref: base,
    searchHref: showAllHref(base, plan),
    previousHref: plan.page > 1 ? at(plan.page - 1) : null,
    nextHref: plan.page < plan.pages ? at(plan.page + 1) : null,
  };
}

export function testsView(plan: TestsPlan, input: CardInput): TestsView {
  return {
    filter: plan.filter,
    sections: plan.sections.map((section) => ({
      module: section.module,
      boxes: [
        kindBox(section.boxes[0], section.module, input),
        kindBox(section.boxes[1], section.module, input),
      ],
    })),
    showAll: plan.showAll === null ? null : showAllView(plan.showAll, input),
  };
}
