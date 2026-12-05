import type { TiersPage } from "@/modules/entitlements";

import { tiersView } from "./tiers-view";

// Ticket 37 (stories 28 and 150 to 154): each Tier's card as the page draws it.

const NOW = new Date("2026-12-05T06:00:00Z");
const END = new Date("2026-12-31T06:00:00Z");
const card = (rank: 0 | 1 | 2, name: string, price: number | null) => ({
  rank,
  name,
  description: `${name} line`,
  price,
  includes: [{ text: "The correct answers after every test", comingSoon: false }],
});
const TIERS = [card(0, "Basic", null), card(1, "Plus", 1500), card(2, "Max", 2500)];
const cover = { startsAt: NOW, endsAt: END, daysLeft: 26, daysTotal: 30, daysUsed: 4 };

const page = (extra: Partial<TiersPage>): TiersPage => ({
  current: { rank: 0, trial: false, cover: null },
  tiers: TIERS,
  offers: [],
  ...extra,
});

describe("the Tiers page's cards", () => {
  it("on Basic: Basic is theirs at Rs 0; Plus and Max carry their prices and requests", () => {
    const shown = tiersView(
      page({
        offers: [
          { kind: "new", rank: 1, amount: 1500 },
          { kind: "new", rank: 2, amount: 2500 },
        ],
      }),
      "a month",
      null,
    );
    expect(shown.cards.map((item) => [item.name, item.price, item.per, item.mine])).toEqual([
      ["Basic", "Rs 0", "", "tier"],
      ["Plus", "Rs 1,500", "a month", null],
      ["Max", "Rs 2,500", "a month", null],
    ]);
    expect(shown.cards[1]?.foot).toEqual([
      { kind: "button", label: "Request Plus", href: "/tiers/request?tier=1" },
    ]);
    expect(shown.cards[0]?.period).toBeNull();
    expect(shown.waiting).toBeNull();
  });

  it("on a Trial: 'Your trial' with its countdown, and Basic says it comes back", () => {
    const shown = tiersView(
      page({
        current: {
          rank: 1,
          trial: true,
          cover: { ...cover, daysLeft: 2, daysTotal: 3, daysUsed: 1 },
        },
      }),
      "a month",
      null,
    );
    expect(shown.cards[1]).toMatchObject({
      mine: "trial",
      period: {
        daysLeft: 2,
        words: "days left",
        ends: "31 Dec 2026",
        used: 1,
        total: 3,
        trial: true,
      },
    });
    expect(shown.cards[0]?.backNote).toBe(
      "Your Tier again when the trial ends, unless you pay for another.",
    );
  });

  it("on Plus: the countdown on Plus, and the upgrade box on Max", () => {
    const shown = tiersView(
      page({
        current: { rank: 1, trial: false, cover },
        offers: [
          {
            kind: "upgrade",
            rank: 2,
            amount: 1000,
            sum: { higher: 2500, lower: 1500 },
            keepsEnd: END,
          },
        ],
      }),
      "a month",
      null,
    );
    expect(shown.cards[1]?.period?.words).toBe("days left");
    expect(shown.cards[2]?.foot).toEqual([
      {
        kind: "upgrade",
        label: "Upgrade to Max",
        href: "/tiers/request?kind=upgrade",
        extra: "Rs 1,000",
        sum: "Rs 2,500 − Rs 1,500 = Rs 1,000",
        keepsEnd: "Your Premium Period keeps its end date, 31 Dec 2026.",
      },
    ]);
  });

  it("on its last day says it ends today, and a price not set says so", () => {
    const shown = tiersView(
      page({
        current: { rank: 2, trial: false, cover: { ...cover, daysLeft: 0 } },
        tiers: [card(0, "Basic", null), card(1, "Plus", null), card(2, "Max", 2500)],
      }),
      "a month",
      { kind: "renewal", tierRank: 2 },
    );
    expect(shown.cards[2]?.period?.words).toBe("ends today");
    expect(shown.cards[1]).toMatchObject({ price: "Price not set yet", per: "" });
    expect(shown.waiting).toBe("Your request for Max is waiting for approval.");
  });
});
