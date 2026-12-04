import type { KindOffer } from "@/modules/entitlements";
import type { ListedTest } from "@/modules/question-bank";
import type { Taken } from "@/modules/results";

import { filterOf, testsView, type AllSection, type ViewInput } from "./view";

/**
 * Ticket 24 (stories 60 to 69): what the Tests page shows, from the published Tests, this
 * Student's Results and what Entitlements offers. Pure, so table-driven where it can be.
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

function input(change: Partial<ViewInput> = {}): ViewInput {
  return {
    filter: "all",
    tests: TESTS,
    taken: new Map(),
    offers: { express: OPEN, module: OPEN },
    takeable: () => true,
    ...change,
  };
}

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
});

describe("under All (story 61)", () => {
  it("shows each Module's next Express Mock and next Module Mock, with its count", () => {
    const view = testsView(input({ taken: new Map([["r1", once]]) }));
    if (view.filter !== "all") throw new Error("not all");
    const ids = (section: AllSection) => section.cards.map((card) => card.id);
    expect(view.sections.map((section) => [section.module, section.count, ids(section)])).toEqual([
      ["reading", 3, ["r2", "r3"]],
      ["listening", 1, ["l1"]],
      ["writing", 1, ["w1"]],
    ]);
  });

  it("offers the first again when every one has been taken, with its Taken badge", () => {
    const view = testsView(
      input({
        taken: new Map([
          ["r1", once],
          ["r2", once],
        ]),
      }),
    );
    if (view.filter !== "all") throw new Error("not all");
    expect(view.sections[0]?.cards[0]).toMatchObject({ id: "r1", taken: once, href: "/tests/r1" });
  });
});

describe("under one Module (story 62)", () => {
  it("shows two boxes, new Tests first, then those taken before, keeping the filter in the links", () => {
    const view = testsView(input({ filter: "reading", taken: new Map([["r1", once]]) }));
    if (view.filter === "all") throw new Error("all");
    expect(view.count).toBe(3);
    const [express, mock] = view.boxes;
    expect(express.fresh.map((card) => card.id)).toEqual(["r2"]);
    expect(express.before.map((card) => card.id)).toEqual(["r1"]);
    expect(mock).toMatchObject({ kind: "module", count: 1, before: [] });
    expect(express.fresh[0]?.href).toBe("/tests/r2?from=reading");
  });
});

describe("what each card offers (stories 56 and 67)", () => {
  it("links a locked Module Mock to the Tiers page, from what Entitlements says", () => {
    const locked: KindOffer = { state: "locked", comesWith: "Plus", gives: ["More"] };
    const view = testsView(input({ filter: "reading", offers: { express: OPEN, module: locked } }));
    if (view.filter === "all") throw new Error("all");
    expect(view.boxes[1].fresh[0]).toMatchObject({ offer: locked, href: "/tiers" });
    expect(view.boxes[0].fresh[0]?.offer).toEqual(OPEN);
  });

  it("marks a Module whose test screen is not built yet as Coming soon, with no link", () => {
    const view = testsView(
      input({ filter: "listening", takeable: (module) => module === "reading" }),
    );
    if (view.filter === "all") throw new Error("all");
    expect(view.boxes[0].fresh[0]).toMatchObject({ offer: { state: "later" }, href: null });
  });

  it("never shows Speaking Tests on the page", () => {
    const view = testsView(input());
    if (view.filter !== "all") throw new Error("not all");
    expect(view.sections.flatMap((section) => section.cards).map((card) => card.id)).not.toContain(
      "s1",
    );
  });
});
