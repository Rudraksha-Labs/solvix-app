import {
  STATUS_WORDS,
  SUBJECT_WORDS,
  SUPPORT_NAME,
  ticketHref,
  ticketNumber,
  type TicketStatus,
} from "@/lib/forms/support";
import { whenWords } from "@/lib/time";
import type {
  ShownBy,
  StudentMessage,
  StudentTicket,
  StudentTicketRow,
  TicketEvent,
} from "@/modules/support";

/**
 * My tickets and one ticket in words (ticket 41; stories 169 to 171 and 271; prototype: My
 * tickets and a ticket), made on the server: what reaches the browser is words, every Admin's
 * part signed "Solvix Support" (decision 132), times in Nepal time.
 */

export type ShownRow = {
  readonly id: string;
  readonly number: string;
  readonly href: string;
  readonly subject: string;
  readonly title: string;
  readonly when: string;
  readonly at: string;
  readonly status: TicketStatus;
  readonly last: { readonly who: string; readonly text: string };
};

export type ShownMessage = {
  readonly id: string;
  readonly kind: StudentMessage["kind"];
  readonly who: string;
  readonly text: string;
  readonly when: string;
  readonly at: string;
};

export type ShownTicket = Omit<ShownRow, "last" | "href"> & {
  readonly from: string;
  readonly device: string;
  readonly fromHref: string | null;
  readonly screenshotHref: string | null;
  readonly resolved: { readonly line: string; readonly note: string | null } | null;
  readonly messages: readonly ShownMessage[];
};

export const TICKET_WORDS = {
  title: "My tickets",
  intro: "Problems you reported, newest first.",
  emptyTitle: "No tickets yet",
  emptyText: "If something does not work, press Help at the bottom right of any page.",
  back: "My tickets",
  conversation: "Conversation",
  reply: "Add a reply",
  replyHint: "Anything more to tell us?",
  sendReply: "Send reply",
  sending: "Sending…",
  fixed: "This is fixed",
  reopen: "Reopen",
  screenshot: "Open the screenshot",
  openResult: "Open the Result",
  failed: "It could not be sent. Check your connection and try again.",
  refused: "This ticket changed. Reload the page to see it.",
} as const;

export function whoWords(by: ShownBy): string {
  return by === "you" ? "You" : SUPPORT_NAME;
}

const EVENT_WORDS: Readonly<Record<TicketEvent, string>> = {
  "in-progress": "Marked in progress",
  resolved: "Resolved",
  reopened: "Reopened",
};

/** "3 open. Problems you reported, newest first." */
export function introWords(rows: readonly { readonly status: TicketStatus }[]): string {
  const open = rows.filter((row) => row.status !== "resolved").length;
  return open === 0 ? TICKET_WORDS.intro : `${String(open)} open. ${TICKET_WORDS.intro}`;
}

const PAGES: readonly (readonly [RegExp, string])[] = [
  [/^\/$/, "Home"],
  [/^\/tests$/, "Tests"],
  [/^\/tests\/[^/]+$/, "A start page"],
  [/^\/attempts\/[^/]+$/, "A test"],
  [/^\/results$/, "Results"],
  [/^\/results\/[^/]+$/, "A Result"],
  [/^\/progress/, "Progress"],
  [/^\/settings/, "Settings"],
  [/^\/notifications/, "Notifications"],
  [/^\/tiers\/request/, "Premium Request"],
  [/^\/tiers/, "Tiers"],
  [/^\/tickets/, "My tickets"],
];

/** The page a report was sent from, by name ("A Result"). */
export function pageWords(page: string): string {
  return PAGES.find(([pattern]) => pattern.test(page))?.[1] ?? "Another page";
}

/** "A Result: Night markets, question 7" */
export function fromWords(context: StudentTicket["context"]): string {
  const test = context.testTitle === null ? "" : `: ${context.testTitle}`;
  const question = context.question === null ? "" : `, question ${String(context.question)}`;
  return `${pageWords(context.page)}${test}${question}`;
}

function messageShown(message: StudentMessage, now: Date): ShownMessage {
  const text =
    message.kind === "event" && message.event !== null ? EVENT_WORDS[message.event] : message.text;
  return {
    ...{ id: message.id, kind: message.kind, who: whoWords(message.by), text },
    ...{ when: whenWords(message.at, now), at: message.at.toISOString() },
  };
}

export function rowShown(row: StudentTicketRow, now: Date): ShownRow {
  return {
    ...{ id: row.id, number: ticketNumber(row.number), href: ticketHref(row.number) },
    ...{ subject: SUBJECT_WORDS[row.subject], title: row.title, status: row.status },
    ...{ when: whenWords(row.openedAt, now), at: row.openedAt.toISOString() },
    last: { who: whoWords(row.last.by), text: row.last.text },
  };
}

function resolvedShown(ticket: StudentTicket, now: Date): ShownTicket["resolved"] {
  if (ticket.resolved === null) return null;
  const by = ticket.resolved.by === "you" ? "you" : SUPPORT_NAME;
  return {
    line: `Resolved by ${by}, ${whenWords(ticket.resolved.at, now)}.`,
    note: ticket.resolved.note,
  };
}

export function ticketShown(ticket: StudentTicket, now: Date): ShownTicket {
  const { context } = ticket;
  return {
    ...{ id: ticket.id, number: ticketNumber(ticket.number), title: ticket.title },
    ...{ subject: SUBJECT_WORDS[ticket.subject], status: ticket.status },
    ...{ when: whenWords(ticket.openedAt, now), at: ticket.openedAt.toISOString() },
    from: fromWords(context),
    device: `${context.browser || "A browser"}, ${String(context.width)} px wide`,
    fromHref: /^\/results\/[^/]+$/.test(context.page) ? context.page : null,
    screenshotHref: ticket.screenshot
      ? `/api/support-tickets/${ticketNumber(ticket.number)}/screenshot`
      : null,
    resolved: resolvedShown(ticket, now),
    messages: ticket.messages.map((message) => messageShown(message, now)),
  };
}

export { STATUS_WORDS };
