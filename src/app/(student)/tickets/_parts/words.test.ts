import type { StudentTicket } from "@/modules/support";

import { fromWords, introWords, pageWords, rowShown, ticketShown } from "./words";

// Ticket 41 (stories 169 to 171 and 271): My tickets and one ticket in words. Every Admin's part
// is "Solvix Support"; the context is said in words.

const NOW = new Date("2026-12-05T06:00:00Z");

const TICKET: StudentTicket = {
  id: "t1",
  number: 1041,
  subject: "result",
  status: "resolved",
  title: "Question 7 marked wrong",
  openedAt: NOW,
  context: {
    page: "/results/a1",
    testTitle: "Night markets",
    question: 7,
    browser: "Chrome on Android",
    width: 390,
  },
  screenshot: true,
  resolved: { at: NOW, by: "support", note: "We fixed the answer list." },
  messages: [
    { id: "m1", kind: "mine", event: null, by: "you", text: "Question 7 marked wrong", at: NOW },
    { id: "m2", kind: "support", event: null, by: "support", text: "Checking.", at: NOW },
    { id: "m3", kind: "event", event: "in-progress", by: "support", text: "", at: NOW },
    { id: "m4", kind: "event", event: "resolved", by: "support", text: "We fixed", at: NOW },
  ],
};

describe("where a ticket was sent from", () => {
  it.each([
    ["/", "Home"],
    ["/results/x", "A Result"],
    ["/tests/x", "A start page"],
    ["/attempts/x", "A test"],
    ["/tiers/request", "Premium Request"],
    ["/settings/goal", "Settings"],
    ["/somewhere", "Another page"],
  ])("%s is %s", (page, words) => {
    expect(pageWords(page)).toBe(words);
  });

  it("names the Test and the question when kept", () => {
    expect(fromWords(TICKET.context)).toBe("A Result: Night markets, question 7");
    expect(fromWords({ ...TICKET.context, testTitle: null, question: null })).toBe("A Result");
  });
});

describe("one ticket in words", () => {
  it("signs Admins' parts Solvix Support and says each event", () => {
    const shown = ticketShown(TICKET, NOW);
    expect(shown.messages.map((message) => [message.who, message.text])).toEqual([
      ["You", "Question 7 marked wrong"],
      ["Solvix Support", "Checking."],
      ["Solvix Support", "Marked in progress"],
      ["Solvix Support", "Resolved"],
    ]);
    expect(shown).toMatchObject({
      number: "ST-1041",
      subject: "My Result or Band Score",
      device: "Chrome on Android, 390 px wide",
      fromHref: "/results/a1",
      screenshotHref: "/api/support-tickets/ST-1041/screenshot",
    });
    expect(shown.resolved?.line).toMatch(/^Resolved by Solvix Support, Today, /);
    expect(shown.resolved?.note).toBe("We fixed the answer list.");
  });

  it("says the Student resolved it when they did", () => {
    const shown = ticketShown({ ...TICKET, resolved: { at: NOW, by: "you", note: null } }, NOW);
    expect(shown.resolved?.line).toMatch(/^Resolved by you, /);
  });
});

describe("My tickets in words", () => {
  it("gives each row its number, address and last words", () => {
    const row = rowShown({ ...TICKET, last: { by: "support", text: "Checking." } }, NOW);
    expect(row).toMatchObject({
      number: "ST-1041",
      href: "/tickets/ST-1041",
      last: { who: "Solvix Support", text: "Checking." },
    });
  });

  it("counts the open tickets", () => {
    expect(
      introWords([{ status: "open" }, { status: "in-progress" }, { status: "resolved" }]),
    ).toBe("2 open. Problems you reported, newest first.");
    expect(introWords([])).toBe("Problems you reported, newest first.");
  });
});
