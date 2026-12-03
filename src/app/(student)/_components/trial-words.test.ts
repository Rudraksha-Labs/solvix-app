import { dayOfWords, daysLeftWords, endedLine, trialTitle, waitingLine } from "./trial-words";

// Ticket 15 (stories 25, 27 and 29; prototype: Home and Settings during a Trial, after it, and
// with a waiting link): what Home and Settings say about the Trial. The Tier's names come from
// Settings (DS-9), passed in.

const RUNNING = { tierName: "Plus", days: 3, daysLeft: 2 };

describe("a running Trial (story 27)", () => {
  it("says the days left, and on the last day that it ends today", () => {
    expect(daysLeftWords({ ...RUNNING, daysLeft: 3 })).toBe("3 days of your Trial left");
    expect(daysLeftWords({ ...RUNNING, daysLeft: 1 })).toBe("1 day of your Trial left");
    expect(daysLeftWords({ ...RUNNING, daysLeft: 0 })).toBe("Your Trial ends today");
  });

  it("titles Home's card with the days of the Tier left, or that it ends today", () => {
    expect(trialTitle(RUNNING)).toBe("2 days of Plus left");
    expect(trialTitle({ ...RUNNING, daysLeft: 1 })).toBe("1 day of Plus left");
    expect(trialTitle({ ...RUNNING, daysLeft: 0 })).toBe("Your Plus Trial ends today");
  });

  it("says which day of the Trial this is", () => {
    expect(dayOfWords({ ...RUNNING, daysLeft: 3 })).toBe("Day 1 of 3");
    expect(dayOfWords(RUNNING)).toBe("Day 2 of 3");
    expect(dayOfWords({ ...RUNNING, daysLeft: 0 })).toBe("Today is the last day");
  });
});

describe("a Trial that has ended (story 29)", () => {
  it("says so once, kindly, with what paying gives", () => {
    expect(endedLine({ tierName: "Plus", days: 3 }, "Basic")).toBe(
      "Your 3-day Plus Trial has ended. You are on Basic now and keep the Results you earned. Plus brings back Module Mocks and Band Scores.",
    );
  });
});

describe("a link waiting for approval (story 25)", () => {
  it("is one quiet line on Home", () => {
    expect(waitingLine("Himal Education")).toBe(
      "Your link to Himal Education is waiting for an Admin to approve it.",
    );
  });
});
