import { SUPPORT_NAME, ticketNumber } from "@/lib/forms/support";
import type { ChangeResult, TicketEvent } from "@/modules/support";

import { pageWords } from "../../../../(student)/tickets/_parts/words";
import type { Said } from "../../consultancies/_parts/words";

/**
 * What the Admin's Support page says (ticket 42; stories 253 to 256; prototype: Admin, Support).
 * The admin side names the Admin who did each thing; the Student sees "Solvix Support" (decision
 * 132), which the page says where it matters.
 */

export const SUPPORT_WORDS = {
  title: "Support",
  allTickets: "All tickets",
  noneMatch: "No tickets match these filters.",
  noneYet: "No tickets yet. When a Student reports a problem, it appears here.",
  conversation: "Conversation",
  markInProgress: "Mark in progress",
  resolve: "Resolve",
  reopen: "Reopen",
  sendReply: "Send reply",
  sending: "Sending…",
  writeReply: "Write a reply first.",
  note: "What was done",
  noteNeeded: "Write a short note on what was done.",
  screenshot: "Screenshot",
  viewLarger: "View larger",
  privateShot: "Private: only Admins and the Student can open it.",
  openTest: "Open this Test in the Question Bank",
  signed: `The Student sees replies and changes signed “${SUPPORT_NAME}”, never your name.`,
} as const;

/** "3 tickets open or in progress, oldest first." */
export function headLine(open: number): string {
  if (open === 0) return "No tickets are open.";
  return `${String(open)} ${open === 1 ? "ticket" : "tickets"} open or in progress, oldest first.`;
}

const MINUTE = 60_000;

/** How long ago a ticket was opened: "Just now", "12 min", "3 h", "1 day", "4 days". */
export function ageWords(openedAt: Date, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - openedAt.getTime()) / MINUTE));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${String(minutes)} min`;
  if (minutes < 60 * 24) return `${String(Math.floor(minutes / 60))} h`;
  const days = Math.floor(minutes / (60 * 24));
  return `${String(days)} ${days === 1 ? "day" : "days"}`;
}

type Where = {
  readonly page: string;
  readonly testTitle: string | null;
  readonly question: number | null;
};

/** Where a ticket was sent from: "A Result: Night markets, question 7". */
export function sentFromWords(where: Where): string {
  const test = where.testTitle === null ? "" : `: ${where.testTitle}`;
  const question = where.question === null ? "" : `, question ${String(where.question)}`;
  return `${pageWords(where.page)}${test}${question}`;
}

/** The device: "Chrome on Android, 390 px wide". */
export function deviceWords(browser: string, width: number): string {
  return `${browser === "" ? "A browser" : browser}, ${String(width)} px wide`;
}

export const EVENT_WORDS: Readonly<Record<TicketEvent, string>> = {
  "in-progress": "Marked in progress",
  resolved: "Resolved",
  reopened: "Reopened",
};

export type SupportAct = "reply" | "in-progress" | "resolve" | "reopen";

const GONE = "This ticket was not found. Reload the page.";
const REFUSALS: Readonly<Record<Exclude<ChangeResult, { ok: true }>["reason"], string>> = {
  invalid: "Check what you wrote and try again.",
  "not-found": GONE,
  refused: "This ticket changed. Reload the page to see it.",
};

function doneWords(act: SupportAct, number: number, student: string): string {
  const id = ticketNumber(number);
  if (act === "reply") return `Reply sent. ${student} sees it in My tickets and Notifications.`;
  if (act === "in-progress") return `${id} is in progress. ${student} is told.`;
  if (act === "resolve") return `${id} resolved. ${student} is told.`;
  return `${id} is open again. ${student} is told.`;
}

/** What the toast says after an action, as the page receives the answer. */
export function saidWords(
  act: SupportAct,
  ticket: { readonly number: number; readonly student: string },
  answer: ChangeResult | { readonly problem: "not-found" },
): Said {
  if ("problem" in answer) return { text: GONE, failed: true };
  if (!answer.ok) return { text: REFUSALS[answer.reason], failed: true };
  return { text: doneWords(act, ticket.number, ticket.student), failed: false };
}
