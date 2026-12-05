import { bannerShown } from "./words";

// Ticket 38 (stories 51, 158 and 159): what the banner of a decided Premium Request says.

const NAMES = ["Basic", "Plus", "Max"] as const;
const ENDS = new Date("2027-01-05T06:00:00Z");

describe("the banner of a decided Premium Request", () => {
  it("says an approval with the Tier and the end date, with a way to the Tests (story 158)", () => {
    expect(
      bannerShown(
        { requestId: "r1", state: "approved", kind: "new", tierRank: 2, endsAt: ENDS },
        NAMES,
      ),
    ).toEqual({
      requestId: "r1",
      approved: true,
      title: "Your Premium Request was approved.",
      text: "You are on Max until 5 Jan 2027. Module Mocks are open.",
      go: { label: "Open the Tests", href: "/tests" },
    });
  });

  it("says a renewal and an upgrade in their own words", () => {
    const renewal = bannerShown(
      { requestId: "r", state: "approved", kind: "renewal", tierRank: 1, endsAt: ENDS },
      NAMES,
    );
    expect(renewal.text).toBe("Your Plus Premium Period now runs until 5 Jan 2027.");
    const upgrade = bannerShown(
      { requestId: "r", state: "approved", kind: "upgrade", tierRank: 2, endsAt: ENDS },
      NAMES,
    );
    expect(upgrade.title).toBe("Your upgrade was approved.");
    expect(upgrade.text).toBe("You are on Max now, until 5 Jan 2027, the same end date.");
  });

  it("says a refusal with a way to read why (story 159), using the Tier's name from Settings", () => {
    expect(
      bannerShown({ requestId: "r2", state: "rejected", kind: "new", tierRank: 1, endsAt: null }, [
        "Free",
        "Silver",
        "Gold",
      ]),
    ).toEqual({
      requestId: "r2",
      approved: false,
      title: "Your request for Silver was not approved.",
      text: "Open it to see why and send a new one.",
      go: { label: "See why", href: "/tiers/request" },
    });
  });
});
