import type { KindOffer, TierOutlook } from "@/modules/entitlements";
import type { ModuleStanding } from "@/modules/progress";
import type { ListedTest } from "@/modules/question-bank";
import type { Taken } from "@/modules/results";

import { addsOf, firstMockOf, pickOf, tilesOf, type PickInput } from "./view";

/** Ticket 33 (stories 36 to 40; decisions 110 and 121): what Home shows, worked out purely. */

const test = (id: string, module: ListedTest["module"], kind: ListedTest["kind"]): ListedTest => ({
  ...{ id, title: `Test ${id}`, module, kind },
  ...{
    minutes: kind === "express" ? 5 : 60,
    size: kind === "express" ? "5 questions" : "40 questions",
  },
});

const TESTS = [
  test("re1", "reading", "express"),
  test("re2", "reading", "express"),
  test("rm1", "reading", "module"),
  test("le1", "listening", "express"),
  test("lm1", "listening", "module"),
  test("we1", "writing", "express"),
  test("wm1", "writing", "module"),
  test("sm1", "speaking", "module"),
];

const TAKEN: Taken = { times: 1, last: null, best: null };
const taken = (...ids: string[]): ReadonlyMap<string, Taken> =>
  new Map(ids.map((id) => [id, TAKEN]));

const standing = (overrides: Partial<ModuleStanding>): ModuleStanding => ({
  ...{ module: "reading", kind: "module", figure: { right: 20, total: 40 } },
  ...{ band: 6, previousBand: null },
  ...overrides,
});

const OPEN: KindOffer = { state: "open", left: 3 };
const LOCKED: KindOffer = { state: "locked", comesWith: "Plus", gives: [] };
const NONE_LEFT: KindOffer = { state: "none-left", offerPremium: true };

const input = (overrides: Partial<PickInput>): PickInput => ({
  ...{ tests: TESTS, taken: taken(), modules: [] },
  ...{ offers: { express: OPEN, module: LOCKED }, takeable: (module) => module !== "speaking" },
  ...overrides,
});

const BASIC: TierOutlook = {
  bandScore: false,
  bandComesWith: "Plus",
  above: [
    { name: "Plus", rank: 1, price: 1500, bandScore: true, gives: ["20 Module Mocks", "A band"] },
    {
      name: "Max",
      rank: 2,
      price: 2500,
      bandScore: true,
      gives: ["30 Module Mocks", "A band", "Why"],
    },
  ],
};

describe("the Module tiles", () => {
  it("shows each Module as new, by its newest band with the change, or by its figure", () => {
    const tiles = tilesOf(
      [
        standing({ band: 6.5, previousBand: 6 }),
        standing({
          module: "listening",
          kind: "express",
          band: null,
          figure: { right: 4, total: 5 },
        }),
      ],
      BASIC,
    );
    expect(tiles).toEqual([
      { module: "reading", state: "band", band: 6.5, change: 0.5 },
      {
        ...{ module: "listening", state: "figure", kind: "express" },
        ...{ figure: { right: 4, total: 5 }, bandWith: "Plus" },
      },
      { module: "writing", state: "new" },
    ]);
  });

  it("has no change on a first band, and no lock when the Tier gives a Band Score", () => {
    const plus = { ...BASIC, bandScore: true };
    const [reading, , writing] = tilesOf(
      [standing({}), standing({ module: "writing", band: null, figure: null })],
      plus,
    );
    expect(reading).toEqual({ module: "reading", state: "band", band: 6, change: null });
    expect(writing).toMatchObject({ state: "figure", figure: null, bandWith: null });
  });
});

describe("today's pick (story 36, decision 110)", () => {
  it("offers a Module not yet tried, saying so", () => {
    const pick = pickOf(input({ modules: [standing({ kind: "express" })], taken: taken("re1") }));
    expect(pick).toEqual({ test: TESTS[3], why: "You have not tried Listening yet." });
  });

  it("otherwise the weakest Module, a Module Mock first when it may be started", () => {
    const modules = [
      standing({ band: 7 }),
      standing({ module: "listening", band: 7.5 }),
      standing({ module: "writing", band: 5.5 }),
    ];
    const pick = pickOf(input({ modules, offers: { express: OPEN, module: OPEN } }));
    expect(pick).toEqual({ test: TESTS[6], why: "Writing is your lowest so far." });
  });

  it("compares a figure with a band on the band's scale, and puts a Module without a figure last", () => {
    const modules = [
      standing({ band: 5 }),
      standing({ module: "listening", band: null, figure: { right: 5, total: 5 } }),
      standing({ module: "writing", band: null, figure: null }),
    ];
    expect(pickOf(input({ modules }))?.test.id).toBe("re1");
  });

  it("always a Test not taken where there is one, in another Module if the weakest has none", () => {
    const modules = [
      standing({ band: 5 }),
      standing({ module: "listening", band: 6 }),
      standing({ module: "writing", band: 7 }),
    ];
    const pick = pickOf(input({ modules, taken: taken("re1", "re2", "le1") }));
    expect(pick).toEqual({ test: TESTS[5], why: null });
  });

  it("offers the first again when every Test has been taken", () => {
    const modules = [
      standing({ band: 5 }),
      standing({ module: "listening" }),
      standing({ module: "writing" }),
    ];
    const all = taken(...TESTS.map((item) => item.id));
    expect(pickOf(input({ modules, taken: all }))?.test.id).toBe("re1");
  });

  it("offers nothing when no kind may be started, or there are no Tests", () => {
    expect(pickOf(input({ offers: { express: NONE_LEFT, module: LOCKED } }))).toBeNull();
    expect(pickOf(input({ tests: [] }))).toBeNull();
  });

  it("never offers a Module whose test screen is not built", () => {
    const pick = pickOf(input({ takeable: (module) => module === "writing" }));
    expect(pick?.test.id).toBe("we1");
  });
});

describe("the first Express Mock (story 40)", () => {
  it("is the first Express Test of the first Module that can be taken", () => {
    expect(firstMockOf(TESTS, () => true)?.id).toBe("re1");
    expect(firstMockOf(TESTS, (module) => module === "listening")?.id).toBe("le1");
    expect(firstMockOf([], () => true)).toBeNull();
  });
});

describe("what Plus and Max add (story 39)", () => {
  it("on Basic: the next Tier, what the higher adds beyond it, and the lowest price", () => {
    expect(addsOf(BASIC, { rank: 0, trial: false })).toEqual({
      next: BASIC.above[0],
      higher: { name: "Max", gives: ["30 Module Mocks", "Why"] },
      from: 1500,
    });
  });

  it("without prices, and with nothing more on the higher Tier", () => {
    const same = {
      ...BASIC,
      above: BASIC.above.map((tier) => ({ ...tier, price: null, gives: ["A band"] })),
    };
    expect(addsOf(same, { rank: 0, trial: false })).toMatchObject({ higher: null, from: null });
  });

  it("is not shown on a Trial, on a paid Tier, or with nothing above", () => {
    expect(addsOf(BASIC, { rank: 0, trial: true })).toBeNull();
    expect(addsOf(BASIC, { rank: 1, trial: false })).toBeNull();
    expect(addsOf({ ...BASIC, above: [] }, { rank: 0, trial: false })).toBeNull();
  });
});
