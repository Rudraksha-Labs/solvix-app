import {
  amountWords,
  daysLeftWords,
  extraWords,
  keepsEndWords,
  leadWords,
  offerButton,
  periodWords,
  sumWords,
  waitingWords,
} from "./words";

// Ticket 37: the words of the Tiers page and the Premium Request page, from Settings (DS-9).

const END = new Date("2026-12-31T06:00:00Z");

describe("the Tiers page's words", () => {
  it.each([
    [1, "a month"],
    [3, "for 3 months"],
  ])("a period of %i month(s) is %s", (months, words) => {
    expect(periodWords(months)).toBe(words);
  });

  it("says a price with its period, or that none is set", () => {
    expect(amountWords(1500, "a month")).toBe("Rs 1,500 a month");
    expect(amountWords(null, "a month")).toBe("Price not set yet");
    expect(extraWords(1000)).toBe("Rs 1,000 extra");
    expect(extraWords(null)).toBe("Price not set yet");
  });

  it("writes the upgrade's sum (story 152)", () => {
    expect(sumWords({ higher: 2500, lower: 1500 })).toBe("Rs 2,500 − Rs 1,500 = Rs 1,000");
    expect(sumWords({ higher: 1000, lower: 1500 })).toBe("Rs 1,000 − Rs 1,500 = Rs 0");
  });

  it.each([
    [0, "ends today"],
    [1, "1 day left"],
    [29, "29 days left"],
  ])("%i days left is %s", (days, words) => {
    expect(daysLeftWords(days)).toBe(words);
  });

  it("leads with where the Student stands", () => {
    const cover = { daysLeft: 29, endsAt: END };
    expect(leadWords({ name: "Plus", trial: false, cover }, "a month")).toBe(
      "You are on Plus: 29 days left, until 31 Dec 2026.",
    );
    expect(
      leadWords({ name: "Plus", trial: true, cover: { ...cover, daysLeft: 2 } }, "a month"),
    ).toBe(
      "You are trying Plus: 2 days left, until 31 Dec 2026. Send a Premium Request to keep it after the trial.",
    );
    expect(leadWords({ name: "Basic", trial: false, cover: null }, "a month")).toBe(
      "Compare what each Tier includes. Pay once a month; there is no automatic renewal.",
    );
    expect(keepsEndWords(END)).toBe("Your Premium Period keeps its end date, 31 Dec 2026.");
  });

  it("says a waiting request in one line", () => {
    expect(waitingWords("new", "Max")).toBe("Your request for Max is waiting for approval.");
    expect(waitingWords("upgrade", "Max")).toBe("Your upgrade to Max is waiting for approval.");
  });

  it("labels each offer's button with the Tier's name and leads to the request page", () => {
    expect(offerButton("new", 1, "Silver")).toEqual({
      label: "Request Silver",
      href: "/tiers/request?tier=1",
    });
    expect(offerButton("renewal", 2, "Gold")).toEqual({
      label: "Renew Gold",
      href: "/tiers/request?tier=2",
    });
    expect(offerButton("upgrade", 2, "Gold")).toEqual({
      label: "Upgrade to Gold",
      href: "/tiers/request?kind=upgrade",
    });
  });
});
