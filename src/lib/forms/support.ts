import { z } from "zod";

import { defineForm } from "@/lib/entry";

import { internalPath } from "./notifications";

/**
 * Support tickets (ticket 41; stories 165 to 172 and 271; decisions 129 and 132): what a ticket
 * is about, its statuses, and what the Student's pages send: a report with its context and an
 * optional screenshot, a reply, "This is fixed" and "Reopen". One schema each, used by the page
 * to say a problem at once and by the server, which checks again (ADR 0010). Safe to import in
 * the browser.
 */

/** What a ticket is about (spec, Data: Support ticket), in the order the dialog shows them. */
export const SUPPORT_SUBJECTS = ["test", "result", "premium", "account", "other"] as const;
export type SupportSubject = (typeof SUPPORT_SUBJECTS)[number];

export const SUBJECT_WORDS: Readonly<Record<SupportSubject, string>> = {
  test: "A test or a question",
  result: "My Result or Band Score",
  premium: "Premium or payment",
  account: "My account",
  other: "Something else",
};

/** A ticket's statuses (spec, Support): Open, In progress, Resolved. */
export const TICKET_STATUSES = ["open", "in-progress", "resolved"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const STATUS_WORDS: Readonly<Record<TicketStatus, string>> = {
  open: "Open",
  "in-progress": "In progress",
  resolved: "Resolved",
};

/** How every Admin reply, change of status and resolution is signed to the Student (decision 132). */
export const SUPPORT_NAME = "Solvix Support";

export const TEXT_MIN = 10;
export const TEXT_MAX = 2000;
export const NOTE_MAX = 500;
export const PAGE_MAX = 200;
export const BROWSER_MAX = 80;
export const QUESTION_MAX = 200;
export const WIDTH_MAX = 10_000;

/** My tickets, and where the browser sends a screenshot's bytes (Files checks them again). */
export const TICKETS_PATH = "/tickets";
export const SCREENSHOT_UPLOAD_PATH = "/api/uploads/screenshots";
export const SCREENSHOT_ACCEPT = "image/png,image/jpeg,image/webp";
export const SCREENSHOT_HINT = "A picture (PNG, JPG or WebP), at most 5 MB.";

/** A ticket's number as people see it: "ST-1041". */
export function ticketNumber(number: number): string {
  return `ST-${String(number)}`;
}

/** One ticket's page: "/tickets/ST-1041". */
export function ticketHref(number: number): string {
  return `${TICKETS_PATH}/${ticketNumber(number)}`;
}

/** A ticket's number in an address ("ST-1041"), answered as the number itself. */
export const ticketNumberParam = z
  .string()
  .regex(/^ST-[1-9]\d{0,8}$/)
  .transform((text) => Number(text.slice(3)));

/** Plain text on one or more lines, with no control characters but new lines and tabs. */
const PLAIN_LINES = /^(?:[^\p{Cc}]|[\n\r\t])*$/u;
/** Plain text on one line, with no control characters at all. */
const PLAIN_LINE = /^[^\p{Cc}]*$/u;

function linesOfText(min: number, max: number, tooShort: string) {
  return z
    .string("Write it as text.")
    .trim()
    .min(min, tooShort)
    .max(max, `Use at most ${max.toLocaleString("en-GB")} characters.`)
    .regex(PLAIN_LINES, "Use plain text.");
}

/**
 * Where the report was sent from (story 167), gathered by the page: the page's address, the
 * Attempt (on a Result or in a test) or the Test (on a start page, or a recording that cannot be
 * played), the question, and the device. The server keeps a Test or a question only when it is
 * the Student's own; the rest is kept as plain words.
 */
export const ticketContext = z.strictObject({
  page: internalPath.max(PAGE_MAX),
  attemptId: z.uuid().optional(),
  testId: z.uuid().optional(),
  question: z.number().int().min(1).max(QUESTION_MAX).optional(),
  browser: z.string().trim().max(BROWSER_MAX).regex(PLAIN_LINE),
  width: z.number().int().min(0).max(WIDTH_MAX),
});
export type TicketContext = z.output<typeof ticketContext>;

export const TEXT_TOO_SHORT = "Write at least 10 characters, so we know what to look at.";

/** "Report a problem" (stories 166 and 167): what it is about, what happened, the context. */
export const openTicketEntry = z.strictObject({
  subject: z.enum(SUPPORT_SUBJECTS, "Choose what it is about."),
  text: linesOfText(TEXT_MIN, TEXT_MAX, TEXT_TOO_SHORT),
  screenshotId: z.uuid().optional(),
  context: ticketContext,
});
export type OpenTicketEntry = z.output<typeof openTicketEntry>;
export const openTicketForm = defineForm(openTicketEntry);

/** "Add a reply" (story 170). */
export const replyEntry = z.strictObject({
  ticketId: z.uuid(),
  text: linesOfText(1, TEXT_MAX, "Write your reply first."),
});
export const replyForm = defineForm(replyEntry);

/** "This is fixed" and "Reopen" (story 170) name only the ticket. */
export const ticketEntry = z.strictObject({ ticketId: z.uuid() });

/** An Admin's note when resolving (ticket 42 builds the form): required, plain text. */
export const resolveNote = linesOfText(1, NOTE_MAX, "Write what was done.");

/** "Mark in progress" and "Reopen" on the Admin's side (ticket 42; story 255) name only the ticket. */
export const ticketForm = defineForm(ticketEntry);

/** "Resolve" on the Admin's side (story 255): the ticket and a short note of what was done. */
export const resolveEntry = z.strictObject({ ticketId: z.uuid(), note: resolveNote });
export const resolveForm = defineForm(resolveEntry);

/** The Admin's Support page (ticket 42; story 253). */
export const SUPPORT_ADMIN_PATH = "/admin/support";

/** The Support page's address: `?status=open&subject=test&open=ST-1041`. */
export const supportQuery = z.strictObject({
  status: z.enum(TICKET_STATUSES).optional(),
  subject: z.enum(SUPPORT_SUBJECTS).optional(),
  open: ticketNumberParam.optional(),
});
export type SupportQuery = {
  readonly status?: TicketStatus | undefined;
  readonly subject?: SupportSubject | undefined;
  readonly open?: number | undefined;
};

/** The Support page's address for these filters and this open ticket. */
export function supportHref(query: SupportQuery): string {
  const params = new URLSearchParams();
  if (query.status !== undefined) params.set("status", query.status);
  if (query.subject !== undefined) params.set("subject", query.subject);
  if (query.open !== undefined) params.set("open", ticketNumber(query.open));
  const search = params.toString();
  return search === "" ? SUPPORT_ADMIN_PATH : `${SUPPORT_ADMIN_PATH}?${search}`;
}
