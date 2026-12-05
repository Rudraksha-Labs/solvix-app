import { offersFor, RENEW_DAYS, type OfferCover } from "./tier-offers";

// Ticket 37 (stories 28 and 150 to 154; spec, Tiers, Premium and the Trial): what the Tiers page
// offers is decided here, from where the Student stands and the prices in Settings, never on the
// page. Table-driven over each Tier, a Trial, and the days left at the seven-day edge.

const END = new Date("2026-12-31T18:15:00Z");
const PRICES = [null, 1500, 2500] as const;

const basic: OfferCover = { rank: 0, trial: false, daysLeft: null, renewed: false, endsAt: null };
const paid = (rank: 1 | 2, daysLeft: number, renewed = false): OfferCover => ({
  rank,
  trial: false,
  daysLeft,
  renewed,
  endsAt: END,
});
const trial = (rank: 1 | 2, daysLeft: number): OfferCover => ({
  rank,
  trial: true,
  daysLeft,
  renewed: false,
  endsAt: END,
});

const NEW_BOTH = [
  { kind: "new", rank: 1, amount: 1500 },
  { kind: "new", rank: 2, amount: 2500 },
];
const UPGRADE = {
  kind: "upgrade",
  rank: 2,
  amount: 1000,
  sum: { higher: 2500, lower: 1500 },
  keepsEnd: END,
};

describe("what the Tiers page offers (stories 28 and 151 to 154)", () => {
  it.each([
    ["Basic: a request for each paid Tier", basic, NEW_BOTH],
    ["a Plus Trial: both requests, to keep it", trial(1, 2), NEW_BOTH],
    ["a Max Trial on its last day: both requests", trial(2, 0), NEW_BOTH],
    ["Plus with 20 days left: only the upgrade", paid(1, 20), [UPGRADE]],
    ["Plus with 8 days left: only the upgrade", paid(1, 8), [UPGRADE]],
    [
      "Plus with 7 days left: Renew and the upgrade",
      paid(1, 7),
      [{ kind: "renewal", rank: 1, amount: 1500 }, UPGRADE],
    ],
    [
      "Plus on its last day: Renew and the upgrade",
      paid(1, 0),
      [{ kind: "renewal", rank: 1, amount: 1500 }, UPGRADE],
    ],
    ["Plus already renewed: only the upgrade", paid(1, 3, true), [UPGRADE]],
    ["Max with 20 days left: nothing", paid(2, 20), []],
    ["Max with 8 days left: nothing", paid(2, 8), []],
    ["Max with 7 days left: Renew", paid(2, 7), [{ kind: "renewal", rank: 2, amount: 2500 }]],
    ["Max already renewed: nothing", paid(2, 1, true), []],
  ] as const)("%s", (_name, cover, offers) => {
    expect(offersFor(cover, PRICES)).toEqual(offers);
  });

  it("offers Renew from seven days left (decision 74)", () => {
    expect(RENEW_DAYS).toBe(7);
  });

  it("asks the prices in Settings, so a changed price changes the amounts", () => {
    expect(offersFor(basic, [null, 900, 1800])).toEqual([
      { kind: "new", rank: 1, amount: 900 },
      { kind: "new", rank: 2, amount: 1800 },
    ]);
    expect(offersFor(paid(1, 20), [null, 900, 1800])).toEqual([
      { ...UPGRADE, amount: 900, sum: { higher: 1800, lower: 900 } },
    ]);
  });

  it("has no amount while a price is not set, and never a negative one", () => {
    expect(offersFor(basic, [null, null, null])).toEqual([
      { kind: "new", rank: 1, amount: null },
      { kind: "new", rank: 2, amount: null },
    ]);
    expect(offersFor(paid(1, 20), [null, 1500, null])).toEqual([
      { ...UPGRADE, amount: null, sum: null },
    ]);
    expect(offersFor(paid(1, 20), [null, 2500, 1500])).toEqual([
      { ...UPGRADE, amount: 0, sum: { higher: 1500, lower: 2500 } },
    ]);
  });
});
