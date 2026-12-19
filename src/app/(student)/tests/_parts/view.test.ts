import type { KindOffer } from "@/modules/entitlements";
import type { IndexedTest, ListedTest } from "@/modules/question-bank";
import type { Taken } from "@/modules/results";

import {
  filterOf,
  showOf,
  testsPlan,
  testsView,
  type CardInput,
  type PlanInput,
  type TestsView,
} from "./view";

/**
 * Tickets 24 and 05 of 8 December 2026 (stories 60 to 69; decisions 184 and 186): what the Tests
 * page shows, from the published Tests, this Student's Results and openings, and what
 * Entitlements offers. Pure, so table-driven where it can be.
 */

const test = (id: string, module: ListedTest["module"], kind: ListedTest["kind"]): ListedTest => ({
  id,
  title: `Test ${id}`,
  module,
  kind,
  minutes: kind === "express" ? 5 : 60,
  size: "5 questions",
});

const TESTS: readonly ListedTest[] = [
  test("r1", "reading", "express"),
  test("r2", "reading", "express"),
  test("r3", "reading", "module"),
  test("l1", "listening", "express"),
  test("w1", "writing", "module"),
  test("s1", "speaking", "module"),
];

const OPEN: KindOffer = { state: "open", left: 3 };
const once: Taken = { times: 1, last: { right: 4, total: 5, band: null }, best: null };

type Input = PlanInput & CardInput;

function input(change: Partial<Input> = {}, tests: readonly ListedTest[] = TESTS): Input {
  const index: IndexedTest[] = tests.map(({ id, title, module, kind }) => ({
    id,
    title,
    module,
    kind,
  }));
  return {
    filter: "all",
    show: null,
    index,
    details: new Map(tests.map((item) => [item.id, item])),
    taken: new Map(),
    opened: new Set(),
    offers: { express: OPEN, module: OPEN },
    takeable: () => true,
    ...change,
  };
}

const viewOf = (change: Partial<Input> = {}, tests?: readonly ListedTest[]): TestsView => {
  const all = input(change, tests);
  return testsView(testsPlan(all), all);
};

const cardsIn = (view: TestsView) =>
  view.sections.flatMap((section) => [...section.boxes[0].cards, ...section.boxes[1].cards]);

const ids = (view: TestsView) =>
  view.sections.map((section) => [
    section.module,
    section.boxes.map((box) => [box.kind, box.count, box.cards.map((card) => card.id), box.more]),
  ]);

/** Many Reading Express Mocks: "Night trains 1" to "Night trains 30". */
const MANY = Array.from({ length: 30 }, (_, index) => ({
  ...test(`n${String(index + 1)}`, "reading", "express"),
  title: `Night trains ${String(index + 1)}`,
}));

describe("the filter from the address (story 60)", () => {
  it.each([
    [undefined, "all"],
    ["reading", "reading"],
    ["listening", "listening"],
    ["writing", "writing"],
    ["speaking", "all"],
    ["READING", "all"],
    [["reading"], "all"],
    ["<script>", "all"],
  ])("%j shows %s", (value, filter) => {
    expect(filterOf(value)).toBe(filter);
  });

  it("reads the Show all pop-up for this page's Modules only", () => {
    expect(showOf({ show: "reading-module" })).toMatchObject({ module: "reading", kind: "module" });
    expect(showOf({ show: "speaking-module" })).toBeNull();
  });
});

describe("under All (decision 186)", () => {
  it("shows each Module's two boxes with at most two Tests each, not taken first", () => {
    const view = viewOf({ taken: new Map([["r1", once]]) });
    expect(ids(view)).toEqual([
      [
        "reading",
        [
          ["express", 2, ["r2", "r1"], false],
          ["module", 1, ["r3"], false],
        ],
      ],
      [
        "listening",
        [
          ["express", 1, ["l1"], false],
          ["module", 0, [], false],
        ],
      ],
      [
        "writing",
        [
          ["express", 0, [], false],
          ["module", 1, ["w1"], false],
        ],
      ],
    ]);
    expect(view.showAll).toBeNull();
  });

  it("offers Show all when a box has more, to the pop-up's address", () => {
    const view = viewOf({}, MANY);
    const box = view.sections[0]?.boxes[0];
    expect(box).toMatchObject({ count: 30, more: true, showHref: "/tests?show=reading-express" });
    expect(box?.cards.map((card) => card.id)).toEqual(["n1", "n2"]);
  });

  it("says when every Test in a box has been taken", () => {
    const view = viewOf({ taken: new Map([["r3", once]]) });
    expect(view.sections[0]?.boxes.map((box) => box.allTaken)).toEqual([false, true]);
  });

  it("never shows Speaking Tests on the page", () => {
    const view = viewOf();
    expect(cardsIn(view).map((card) => card.id)).not.toContain("s1");
  });
});

describe("under one Module (decision 186)", () => {
  it("shows that Module's two boxes with at most four Tests each, keeping the filter", () => {
    const view = viewOf({ filter: "reading" }, MANY);
    expect(view.sections).toHaveLength(1);
    const [express] = view.sections[0]?.boxes ?? [];
    expect(express?.cards.map((card) => card.id)).toEqual(["n1", "n2", "n3", "n4"]);
    expect(express?.showHref).toBe("/tests?module=reading&show=reading-express");
    expect(express?.cards[0]?.href).toBe("/tests/n1?from=reading");
  });

  it("puts Tests taken before after the others", () => {
    const view = viewOf({ filter: "reading", taken: new Map([["n1", once]]) }, MANY);
    expect(view.sections[0]?.boxes[0].cards.map((card) => card.id)).toEqual([
      "n2",
      "n3",
      "n4",
      "n5",
    ]);
  });
});

describe("the Show all pop-up (decision 186)", () => {
  const show = (query = "", page = 1) =>
    viewOf({ filter: "reading", show: { module: "reading", kind: "express", query, page } }, MANY)
      .showAll;

  it("shows twelve Tests a page, with the page, the total and the addresses", () => {
    expect(show()).toMatchObject({
      module: "reading",
      kind: "express",
      page: 1,
      pages: 3,
      total: 30,
      closeHref: "/tests?module=reading",
      searchHref: "/tests?module=reading&show=reading-express",
      previousHref: null,
      nextHref: "/tests?module=reading&show=reading-express&page=2",
    });
    expect(show()?.cards).toHaveLength(12);
    expect(show("", 3)?.cards.map((card) => card.id)).toEqual([
      "n25",
      "n26",
      "n27",
      "n28",
      "n29",
      "n30",
    ]);
    expect(show("", 3)?.previousHref).toBe("/tests?module=reading&show=reading-express&page=2");
  });

  it("searches titles, keeping the search on every page's address", () => {
    const found = show("trains 1");
    expect(found?.cards.map((card) => card.title)).toEqual([
      "Night trains 1",
      ...Array.from({ length: 10 }, (_, index) => `Night trains ${String(index + 10)}`),
    ]);
    expect(found?.total).toBe(11);
    expect(found?.nextHref).toBeNull();
    expect(show("night", 1)?.nextHref).toBe(
      "/tests?module=reading&show=reading-express&q=night&page=2",
    );
  });

  it("never finds a Test by a title only its unpublished change has (security review)", () => {
    const live = { ...test("d1", "reading", "express"), title: "Night trains 5" };
    const all = input(
      { filter: "reading", show: { module: "reading", kind: "express", query: "secret", page: 1 } },
      [live],
    );
    const drafted = { ...all, index: [{ ...live, title: "Secret topic draft" }] };
    expect(testsView(testsPlan(drafted), drafted).showAll?.cards).toEqual([]);
  });

  it("finds nothing for a search that matches nothing", () => {
    expect(show("boats")).toMatchObject({ total: 0, pages: 1, cards: [] });
  });

  it("shows a page past the end as the last", () => {
    expect(show("", 40)?.page).toBe(3);
  });

  it("asks for the details of only the Tests it shows", () => {
    const plan = testsPlan(
      input(
        { filter: "reading", show: { module: "reading", kind: "express", query: "", page: 2 } },
        MANY,
      ),
    );
    expect(plan.ids).toEqual([
      "n1",
      "n2",
      "n3",
      "n4",
      ...Array.from({ length: 12 }, (_, index) => `n${String(index + 13)}`),
    ]);
  });
});

describe("what each card offers (stories 56 and 67)", () => {
  it("links a locked Module Mock to the Tiers page, from what Entitlements says", () => {
    const locked: KindOffer = { state: "locked", comesWith: "Plus", gives: ["More"] };
    const view = viewOf({ filter: "reading", offers: { express: OPEN, module: locked } });
    const [express, mock] = view.sections[0]?.boxes ?? [];
    expect(mock?.cards[0]).toMatchObject({ offer: locked, href: "/tiers" });
    expect(express?.cards[0]?.offer).toEqual(OPEN);
  });

  it("marks a Module whose test screen is not built yet as Coming soon, with no link", () => {
    const view = viewOf({ filter: "listening", takeable: (module) => module === "reading" });
    expect(view.sections[0]?.boxes[0].cards[0]).toMatchObject({
      offer: { state: "later" },
      href: null,
    });
  });

  it("leaves out a Test it has no details for", () => {
    const all = input();
    const view = testsView(testsPlan(all), { ...all, details: new Map() });
    expect(view.sections[0]?.boxes[0]).toMatchObject({ count: 2, cards: [] });
  });
});

describe("New until opened (decision 184)", () => {
  it.each([
    ["never opened, never taken", new Set<string>(), new Map<string, Taken>(), true],
    ["opened, never taken", new Set(["r1"]), new Map<string, Taken>(), false],
    ["taken, never noted as opened", new Set<string>(), new Map([["r1", once]]), false],
    ["opened and taken", new Set(["r1"]), new Map([["r1", once]]), false],
  ])("a Test %s", (_, opened, taken, isNew) => {
    const view = viewOf({ filter: "reading", opened, taken });
    expect(cardsIn(view).find((card) => card.id === "r1")?.isNew).toBe(isNew);
  });
});
