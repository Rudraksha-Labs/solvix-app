import { ageWords, deviceWords, headLine, saidWords, sentFromWords } from "./words";

// Ticket 42: what the Admin's Support page says.

const NOW = new Date("2026-12-05T06:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);

describe("the Support page's words", () => {
  it("says how many tickets wait", () => {
    expect(headLine(0)).toBe("No tickets are open.");
    expect(headLine(1)).toBe("1 ticket open or in progress, oldest first.");
    expect(headLine(4)).toBe("4 tickets open or in progress, oldest first.");
  });

  it("says a ticket's age in minutes, hours or days", () => {
    expect(
      [0, 12, 59, 60, 23 * 60 + 59, 24 * 60, 4 * 24 * 60].map((m) => ageWords(ago(m), NOW)),
    ).toEqual(["Just now", "12 min", "59 min", "1 h", "23 h", "1 day", "4 days"]);
    expect(ageWords(ago(-5), NOW)).toBe("Just now");
  });

  it("says where a ticket was sent from and on what device", () => {
    expect(sentFromWords({ page: "/results/x", testTitle: "Night markets", question: 7 })).toBe(
      "A Result: Night markets, question 7",
    );
    expect(sentFromWords({ page: "/", testTitle: null, question: null })).toBe("Home");
    expect(deviceWords("Chrome on Android", 390)).toBe("Chrome on Android, 390 px wide");
    expect(deviceWords("", 1440)).toBe("A browser, 1440 px wide");
  });

  it("says what happened after each action, naming the ticket and the Student", () => {
    const ticket = { number: 1041, student: "Kabita" };
    const ok = { ok: true } as const;
    expect(saidWords("reply", ticket, ok)).toEqual({
      text: "Reply sent. Kabita sees it in My tickets and Notifications.",
      failed: false,
    });
    expect(saidWords("in-progress", ticket, ok).text).toBe(
      "ST-1041 is in progress. Kabita is told.",
    );
    expect(saidWords("resolve", ticket, ok).text).toBe("ST-1041 resolved. Kabita is told.");
    expect(saidWords("reopen", ticket, ok).text).toBe("ST-1041 is open again. Kabita is told.");
    expect(saidWords("reopen", ticket, { ok: false, reason: "refused" })).toEqual({
      text: "This ticket changed. Reload the page to see it.",
      failed: true,
    });
    expect(saidWords("reply", ticket, { ok: false, reason: "invalid" }).failed).toBe(true);
    expect(saidWords("reply", ticket, { problem: "not-found" }).failed).toBe(true);
  });
});
