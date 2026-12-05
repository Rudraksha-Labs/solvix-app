import "server-only";

import type { Executor } from "@/lib/db";
import {
  SUBJECT_WORDS,
  supportHref,
  ticketNumber,
  type SupportQuery,
  type TicketStatus,
} from "@/lib/forms/support";
import { whenWords } from "@/lib/time";
import { adminNamesByIds, studentsByIds } from "@/modules/accounts";
import {
  adminTicket,
  adminTickets,
  openTicketCount,
  type AdminMessage,
  type AdminTicket,
  type AdminTicketRow,
} from "@/modules/support";

import { ageWords, deviceWords, EVENT_WORDS, sentFromWords } from "./words";

/**
 * The Support page's rows and open ticket (ticket 42; stories 253 to 256), put together from the
 * modules that own them: the tickets from Support, the Students' and Admins' names from Accounts.
 * What leaves here is words; it reaches only Admins.
 */

export type SupportRowShown = {
  readonly id: string;
  readonly number: string;
  readonly href: string;
  readonly student: string;
  readonly subject: string;
  readonly status: TicketStatus;
  readonly title: string;
  readonly from: string;
  readonly age: string;
};

export type MessageShown = {
  readonly id: string;
  readonly kind: AdminMessage["kind"];
  readonly who: string;
  readonly text: string;
  readonly when: string;
  readonly at: string;
};

export type TicketShown = {
  readonly id: string;
  readonly number: number;
  readonly numberText: string;
  readonly title: string;
  readonly status: TicketStatus;
  readonly subject: string;
  readonly student: { readonly id: string; readonly name: string; readonly email: string };
  readonly opened: string;
  readonly from: string;
  readonly testHref: string | null;
  readonly device: string;
  readonly screenshotHref: string | null;
  readonly resolved: { readonly line: string; readonly note: string | null } | null;
  readonly messages: readonly MessageShown[];
  readonly listHref: string;
};

export type SupportPageData = {
  readonly open: number;
  readonly rows: readonly SupportRowShown[];
  readonly detail: TicketShown | null;
};

const A_STUDENT = "A Student";
const AN_ADMIN = "An Admin";

async function studentNames(db: Executor, ids: readonly string[]) {
  const people = await studentsByIds(db, [...new Set(ids)]);
  return new Map(people.map((person) => [person.id, person]));
}

function rowShown(
  row: AdminTicketRow,
  context: { names: ReadonlyMap<string, { name: string }>; query: SupportQuery; now: Date },
): SupportRowShown {
  return {
    ...{ id: row.id, number: ticketNumber(row.number), status: row.status, title: row.title },
    href: supportHref({ ...context.query, open: row.number }),
    student: context.names.get(row.studentId)?.name ?? A_STUDENT,
    ...{ subject: SUBJECT_WORDS[row.subject], from: sentFromWords(row.context) },
    age: ageWords(row.openedAt, context.now),
  };
}

type Who = { readonly student: string; readonly admins: ReadonlyMap<string, string> };

function nameOf(byRole: string, byId: string, who: Who): string {
  return byRole === "student" ? who.student : (who.admins.get(byId) ?? AN_ADMIN);
}

function messageShown(message: AdminMessage, who: Who, now: Date): MessageShown {
  const text =
    message.kind === "event" && message.event !== null
      ? `${EVENT_WORDS[message.event]}${message.text === "" ? "" : `: ${message.text}`}`
      : message.text;
  return {
    ...{ id: message.id, kind: message.kind, text },
    who: nameOf(message.byRole, message.byId, who),
    ...{ when: whenWords(message.at, now), at: message.at.toISOString() },
  };
}

async function whoOf(db: Executor, ticket: AdminTicket) {
  const adminIds = ticket.messages.map((message) => message.byId);
  const [students, admins] = await Promise.all([
    studentNames(db, [ticket.studentId]),
    adminNamesByIds(db, [...new Set(adminIds)]),
  ]);
  const student = students.get(ticket.studentId);
  return { name: student?.name ?? A_STUDENT, email: student?.email ?? "", admins };
}

function resolvedShown(ticket: AdminTicket, who: Who, now: Date): TicketShown["resolved"] {
  const { resolved } = ticket;
  if (resolved === null) return null;
  const by = nameOf(resolved.byRole, resolved.byId, who);
  return { line: `Resolved by ${by}, ${whenWords(resolved.at, now)}`, note: resolved.note };
}

/** One ticket in words, with which Admin did each thing (stories 254 to 256). */
export async function ticketShown(
  db: Executor,
  ticket: AdminTicket,
  context: { readonly query: SupportQuery; readonly now: Date },
): Promise<TicketShown> {
  const people = await whoOf(db, ticket);
  const who = { student: people.name, admins: people.admins };
  const { context: where, number } = ticket;
  return {
    ...{ id: ticket.id, number, numberText: ticketNumber(number), title: ticket.title },
    ...{ status: ticket.status, subject: SUBJECT_WORDS[ticket.subject] },
    student: { id: ticket.studentId, name: people.name, email: people.email },
    ...{ opened: whenWords(ticket.openedAt, context.now), from: sentFromWords(where) },
    testHref: where.testId === null ? null : `/admin/tests/${where.testId}`,
    device: deviceWords(where.browser, where.width),
    screenshotHref: ticket.screenshot
      ? `/api/support-tickets/${ticketNumber(number)}/screenshot`
      : null,
    resolved: resolvedShown(ticket, who, context.now),
    messages: ticket.messages.map((message) => messageShown(message, who, context.now)),
    listHref: supportHref({ ...context.query, open: undefined }),
  };
}

/**
 * Everything the page shows, read at one moment (story 253): the tickets the filters let through,
 * the count of open ones, and the ticket asked for, else the first in the list; null when the
 * number asked for is no ticket's.
 */
export async function supportPage(
  db: Executor,
  query: SupportQuery,
  now: Date,
): Promise<SupportPageData | null> {
  const [tickets, open] = await Promise.all([
    adminTickets(db, { status: query.status, subject: query.subject }),
    openTicketCount(db),
  ]);
  const chosen = await adminTicket(db, query.open ?? tickets[0]?.number ?? Number.NaN);
  if (query.open !== undefined && chosen === null) return null;
  const names = await studentNames(
    db,
    tickets.map((ticket) => ticket.studentId),
  );
  return {
    open,
    rows: tickets.map((row) => rowShown(row, { names, query, now })),
    detail: chosen === null ? null : await ticketShown(db, chosen, { query, now }),
  };
}

/** A Student's own tickets for their page (story 184), each opening on the Support page. */
export async function studentSupportRows(
  db: Executor,
  student: { readonly id: string; readonly name: string },
  now: Date,
): Promise<readonly SupportRowShown[]> {
  const tickets = await adminTickets(db, { studentId: student.id });
  const names = new Map([[student.id, { name: student.name }]]);
  return tickets.map((row) => rowShown(row, { names, query: {}, now }));
}
