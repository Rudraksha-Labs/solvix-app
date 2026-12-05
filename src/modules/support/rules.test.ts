import type { TicketStatus } from "@/lib/forms/support";

import { mayChangeStatus, mayReply, noticeWords, titleOf, type StatusChange } from "./rules";

// Ticket 41 (spec, Support; decision 129): the ticket status rules, table by table.

type Row = readonly [TicketStatus, StatusChange, "student" | "admin", boolean];

const CHANGES: readonly Row[] = [
  ["open", { to: "in-progress" }, "admin", true],
  ["open", { to: "in-progress" }, "student", false],
  ["in-progress", { to: "in-progress" }, "admin", false],
  ["resolved", { to: "in-progress" }, "admin", false],
  ["open", { to: "resolved", note: "Fixed the audio." }, "admin", true],
  ["in-progress", { to: "resolved", note: "Fixed the audio." }, "admin", true],
  ["open", { to: "resolved" }, "admin", false],
  ["open", { to: "resolved", note: "   " }, "admin", false],
  ["open", { to: "resolved" }, "student", true],
  ["in-progress", { to: "resolved" }, "student", true],
  ["resolved", { to: "resolved" }, "student", false],
  ["resolved", { to: "resolved", note: "Again" }, "admin", false],
  ["resolved", { to: "open" }, "student", true],
  ["resolved", { to: "open" }, "admin", true],
  ["open", { to: "open" }, "student", false],
  ["in-progress", { to: "open" }, "admin", false],
];

describe("who may change a ticket's status, and from where", () => {
  it.each(CHANGES)("%s, %j by a %s: %s", (status, change, role, allowed) => {
    expect(mayChangeStatus(status, change, role)).toBe(allowed);
  });
});

describe("who may reply", () => {
  it.each([
    ["open", "student", true],
    ["in-progress", "student", true],
    ["resolved", "student", false],
    ["resolved", "admin", true],
    ["open", "admin", true],
  ] as const)("%s, a %s: %s", (status, role, allowed) => {
    expect(mayReply(status, role)).toBe(allowed);
  });
});

describe("a ticket's title", () => {
  it("is the first line that has words", () => {
    expect(titleOf("\n  The audio stops in Part 2  \nThen nothing")).toBe(
      "The audio stops in Part 2",
    );
  });

  it("is cut at 120 characters", () => {
    const title = titleOf("a".repeat(200));
    expect(title).toHaveLength(120);
    expect(title.endsWith("…")).toBe(true);
  });
});

describe("words a notification may carry", () => {
  it("drops markup and control characters and keeps one line", () => {
    expect(noticeWords("Fixed <b>it</b>\n\tnow", 300)).toBe("Fixed bit/b now");
  });

  it("is cut to the length asked", () => {
    expect(noticeWords("word ".repeat(100), 20)).toHaveLength(20);
  });
});
