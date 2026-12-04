import { z } from "zod";

import type { TestKind, TestModule } from "@/lib/test-format";
import type { KindOffer } from "@/modules/entitlements";
import type { ListedTest } from "@/modules/question-bank";
import { nextTest, type Taken } from "@/modules/results";

/**
 * What the Tests page shows (ticket 24; stories 60 to 69; decisions 110, 121 to 124), worked out
 * on the server from the published Tests, this Student's own Results and what Entitlements
 * offers. Pure, so it is tested on its own.
 */

/** The Modules with Tests on this page; Speaking is "Coming soon" (story 68). */
export const PAGE_MODULES = ["reading", "listening", "writing"] as const;
export type PageModule = (typeof PAGE_MODULES)[number];
export type Filter = "all" | PageModule;

/** The filter from the page's address; anything else is "All". */
export function filterOf(value: unknown): Filter {
  const parsed = z.enum(PAGE_MODULES).safeParse(value);
  return parsed.success ? parsed.data : "all";
}

/** What a card offers: what Entitlements says, or "Coming soon" where the screen is not built. */
export type CardOffer = KindOffer | { readonly state: "later" };

export type TestCardView = Omit<ListedTest, "module"> & {
  readonly module: PageModule;
  readonly taken: Taken | null;
  readonly offer: CardOffer;
  /** Where the card goes: the start page (keeping the filter), or the Tiers page when locked. */
  readonly href: string | null;
};

export type AllSection = {
  readonly module: PageModule;
  readonly count: number;
  readonly cards: readonly TestCardView[];
};

export type KindBox = {
  readonly kind: TestKind;
  readonly count: number;
  readonly fresh: readonly TestCardView[];
  readonly before: readonly TestCardView[];
};

export type TestsView =
  | { readonly filter: "all"; readonly sections: readonly AllSection[] }
  | {
      readonly filter: PageModule;
      readonly count: number;
      readonly boxes: readonly [KindBox, KindBox];
    };

export type ViewInput = {
  readonly filter: Filter;
  readonly tests: readonly ListedTest[];
  readonly taken: ReadonlyMap<string, Taken>;
  readonly offers: Readonly<Record<TestKind, KindOffer>>;
  /** Whether a Module's test screen is built. */
  readonly takeable: (module: TestModule) => boolean;
};

const isPageModule = (module: TestModule): module is PageModule =>
  PAGE_MODULES.some((item) => item === module);

function hrefOf(test: ListedTest, offer: CardOffer, filter: Filter): string | null {
  if (offer.state === "later") return null;
  if (offer.state === "locked") return "/tiers";
  return filter === "all" ? `/tests/${test.id}` : `/tests/${test.id}?from=${filter}`;
}

function cardOf(test: ListedTest & { module: PageModule }, input: ViewInput): TestCardView {
  const offer: CardOffer = input.takeable(test.module)
    ? input.offers[test.kind]
    : { state: "later" };
  return {
    ...test,
    taken: input.taken.get(test.id) ?? null,
    offer,
    href: hrefOf(test, offer, input.filter),
  };
}

function ofModule(input: ViewInput, module: PageModule): readonly ListedTest[] {
  return input.tests.filter((test) => test.module === module);
}

function cardsOf(input: ViewInput, tests: readonly ListedTest[]): readonly TestCardView[] {
  return tests.flatMap((test) =>
    isPageModule(test.module) ? [cardOf({ ...test, module: test.module }, input)] : [],
  );
}

/** Under "All": each Module's next Express Mock and next Module Mock (story 61). */
function allSection(input: ViewInput, module: PageModule): AllSection {
  const tests = ofModule(input, module);
  const picks = (["express", "module"] as const).flatMap((kind) => {
    const next = nextTest(
      tests.filter((test) => test.kind === kind),
      input.taken,
    );
    return next === null ? [] : [next];
  });
  return { module, count: tests.length, cards: cardsOf(input, picks) };
}

/** Under one Module: a box per Test Kind, new ones first, then "Taken before" (story 62). */
function kindBox(input: ViewInput, tests: readonly ListedTest[], kind: TestKind): KindBox {
  const cards = cardsOf(
    input,
    tests.filter((test) => test.kind === kind),
  );
  return {
    kind,
    count: cards.length,
    fresh: cards.filter((card) => card.taken === null),
    before: cards.filter((card) => card.taken !== null),
  };
}

export function testsView(input: ViewInput): TestsView {
  const { filter } = input;
  if (filter === "all")
    return { filter, sections: PAGE_MODULES.map((module) => allSection(input, module)) };
  const tests = ofModule(input, filter);
  return {
    filter,
    count: tests.length,
    boxes: [kindBox(input, tests, "express"), kindBox(input, tests, "module")],
  };
}
