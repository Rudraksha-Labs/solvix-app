import type { PaymentShown } from "@/lib/forms/payment-methods";
import type { TiersPage } from "@/modules/entitlements";
import type { StudentRequest } from "@/modules/premium";

import { requestView, type RequestInputs } from "./request-view";

// Ticket 37 (stories 155 to 157): which state the Premium Request page shows, from the offers,
// the Student's own requests and the address.

const NOW = new Date("2026-12-05T06:00:00Z");
const END = new Date("2026-12-31T06:00:00Z");
const card = (rank: 0 | 1 | 2, name: string, price: number | null) => ({
  rank,
  name,
  description: "",
  price,
  includes: [],
});
const TIERS = [card(0, "Basic", null), card(1, "Plus", 1500), card(2, "Max", 2500)];

const basicPage: TiersPage = {
  current: { rank: 0, trial: false, cover: null },
  tiers: TIERS,
  offers: [
    { kind: "new", rank: 1, amount: 1500 },
    { kind: "new", rank: 2, amount: 2500 },
  ],
};
const cover = { startsAt: NOW, endsAt: END, daysLeft: 26, daysTotal: 30, daysUsed: 4 };
const plusPage: TiersPage = {
  current: { rank: 1, trial: false, cover },
  tiers: TIERS,
  offers: [
    { kind: "upgrade", rank: 2, amount: 1000, sum: { higher: 2500, lower: 1500 }, keepsEnd: END },
  ],
};
const maxPage: TiersPage = { current: { rank: 2, trial: false, cover }, tiers: TIERS, offers: [] };

const request = (state: StudentRequest["state"], extra: Partial<StudentRequest> = {}) => ({
  id: crypto.randomUUID(),
  kind: "new" as const,
  tierRank: 1 as const,
  amount: 1500,
  state,
  note: null,
  sentAt: NOW,
  cancelledAt: null,
  decidedAt: null,
  reason: null,
  ...extra,
});

const inputs = (extra: Partial<RequestInputs>): RequestInputs => ({
  page: basicPage,
  requests: [],
  query: {},
  per: "a month",
  instructions: "Pay to the shop.",
  priceLine: "Pay the price of the Tier you choose: {prices}.",
  methods: [],
  now: NOW,
  ...extra,
});

describe("the Premium Request page's state", () => {
  it("on Basic: the form with both Tiers, the first chosen, and the prices to pay", () => {
    const view = requestView(inputs({}));
    expect(view).toMatchObject({
      state: "form",
      upgrade: null,
      chosen: "1",
      instructions: "Pay to the shop.",
      payLine: "Pay the price of the Tier you choose: Plus Rs 1,500 a month, Max Rs 2,500 a month.",
      rejected: null,
    });
    if (view.state === "form")
      expect(view.choices.map((choice) => [choice.name, choice.price])).toEqual([
        ["Plus", "Rs 1,500 a month"],
        ["Max", "Rs 2,500 a month"],
      ]);
  });

  it("fills each {prices} in the Admin's price line with the Tiers' names and prices", () => {
    const view = requestView(inputs({ priceLine: "Send {prices}. Only {prices}!" }));
    expect(view).toMatchObject({
      payLine:
        "Send Plus Rs 1,500 a month, Max Rs 2,500 a month. Only Plus Rs 1,500 a month, Max Rs 2,500 a month!",
    });
  });

  it("follows the Tiers' names and prices, never words of its own", () => {
    const renamed = [card(0, "Free", null), card(1, "Silver", 900), card(2, "Gold", 1900)];
    const page: TiersPage = {
      ...basicPage,
      tiers: renamed,
      offers: [
        { kind: "new", rank: 1, amount: 900 },
        { kind: "new", rank: 2, amount: 1900 },
      ],
    };
    expect(requestView(inputs({ page, per: "for 3 months", priceLine: "{prices}" }))).toMatchObject(
      { payLine: "Silver Rs 900 for 3 months, Gold Rs 1,900 for 3 months" },
    );
  });

  it("passes on the Payment Methods in the Admin's order (ticket 03)", () => {
    const methods: PaymentShown[] = [
      { id: "b", provider: "khalti", name: "Khalti", steps: "", pictureUrl: null },
      { id: "a", provider: "esewa", name: "eSewa", steps: "Scan.", pictureUrl: "https://x.test/a" },
    ];
    expect(requestView(inputs({ methods }))).toMatchObject({ methods });
  });

  it("shows no price line when the Admin left it empty", () => {
    expect(requestView(inputs({ priceLine: "" }))).toMatchObject({ payLine: "" });
  });

  it("keeps a price line with no {prices} as the Admin wrote it", () => {
    expect(requestView(inputs({ priceLine: "Ask us for the price." }))).toMatchObject({
      payLine: "Ask us for the price.",
    });
  });

  it("keeps the upgrade line, whatever the price line says", () => {
    expect(requestView(inputs({ page: plusPage, priceLine: "" }))).toMatchObject({
      payLine: "Pay only the difference: Rs 1,000 extra (Rs 2,500 − Rs 1,500 = Rs 1,000).",
    });
  });

  it("opens with the Tier the address chose (story 151)", () => {
    expect(requestView(inputs({ query: { tier: "2" } }))).toMatchObject({ chosen: "2" });
  });

  it("sends a Student not on Plus who asks for the upgrade to the ordinary form", () => {
    expect(requestView(inputs({ query: { kind: "upgrade" } }))).toMatchObject({
      state: "form",
      upgrade: null,
      chosen: "1",
    });
  });

  it("on Plus: the upgrade, fixed to Max at the difference, keeping the end date (story 156)", () => {
    expect(requestView(inputs({ page: plusPage }))).toEqual({
      state: "form",
      upgrade: {
        name: "Max",
        fromName: "Plus",
        price: "Rs 1,000",
        extra: "Rs 1,000 extra",
        sum: "Rs 2,500 − Rs 1,500 = Rs 1,000",
        keepsEnd: "Your Premium Period keeps its end date, 31 Dec 2026.",
      },
      choices: [],
      chosen: null,
      instructions: "Pay to the shop.",
      methods: [],
      payLine: "Pay only the difference: Rs 1,000 extra (Rs 2,500 − Rs 1,500 = Rs 1,000).",
      rejected: null,
      earlier: [],
    });
  });

  it("on Max with time left: nothing to ask for", () => {
    expect(requestView(inputs({ page: maxPage }))).toMatchObject({
      state: "nothing",
      line: "You are on Max: 26 days left, until 31 Dec 2026. Renew shows on the Tiers page in the last seven days.",
    });
  });

  it("with a request waiting: the waiting request, and the others as earlier ones (story 157)", () => {
    const waiting = request("waiting", { tierRank: 2, amount: 2500 });
    const cancelled = request("cancelled");
    const view = requestView(inputs({ requests: [waiting, cancelled] }));
    expect(view).toMatchObject({
      state: "waiting",
      request: { id: waiting.id, tierName: "Max", amount: "Rs 2,500 a month", keepsEnd: null },
    });
    expect(view.earlier.map((row) => [row.stateWords, row.tierName])).toEqual([
      ["Cancelled", "Plus"],
    ]);
  });

  it("a waiting upgrade says it keeps the end date", () => {
    const waiting = request("waiting", { kind: "upgrade", tierRank: 2, amount: 1000 });
    expect(requestView(inputs({ page: plusPage, requests: [waiting] }))).toMatchObject({
      request: { amount: "Rs 1,000 extra", keepsEnd: "31 Dec 2026", fromName: "Plus" },
    });
  });

  it("after a refusal: the form again, with the reason, and the refusal listed", () => {
    const rejected = request("rejected", { reason: "The amount cannot be read." });
    const view = requestView(inputs({ requests: [rejected] }));
    expect(view).toMatchObject({ state: "form", rejected: "The amount cannot be read." });
    expect(view.earlier[0]).toMatchObject({
      stateWords: "Not approved",
      reason: "The amount cannot be read.",
    });
  });
});
