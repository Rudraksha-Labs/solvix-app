import { and, asc, eq, ne, sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";
import {
  SUPPORT_SUBJECTS,
  TICKET_STATUSES,
  type SupportSubject,
  type TicketStatus,
} from "@/lib/forms/support";

import type { TicketEvent } from "./reads";
import type { SupportRole } from "./rules";
import { supportTickets, ticketMessages } from "./tables";

/**
 * Reading tickets on the Admin's side (ticket 42; stories 184 and 253 to 256; decisions 129 and
 * 132): every ticket, Open and In progress oldest first and then resolved ones newest first,
 * filtered by status, by what it is about or by Student; one ticket with its whole conversation,
 * its context with the Test, and which Admin (or the Student) did each thing. Only admin pages
 * call these; the Student's pages read through `reads.ts`, which never carries an Admin's id.
 */

export type AdminTicketFilter = {
  readonly status?: TicketStatus | undefined;
  readonly subject?: SupportSubject | undefined;
  readonly studentId?: string | undefined;
};

export type AdminTicketRow = {
  readonly id: string;
  readonly number: number;
  readonly studentId: string;
  readonly subject: SupportSubject;
  readonly status: TicketStatus;
  readonly title: string;
  readonly openedAt: Date;
  readonly resolvedAt: Date | null;
  readonly context: {
    readonly page: string;
    readonly testTitle: string | null;
    readonly question: number | null;
  };
};

export type AdminMessage = {
  readonly id: string;
  readonly kind: "student" | "admin" | "event";
  readonly event: TicketEvent | null;
  readonly byId: string;
  readonly byRole: SupportRole;
  readonly text: string;
  readonly at: Date;
};

export type AdminTicket = Omit<AdminTicketRow, "context"> & {
  readonly context: AdminTicketRow["context"] & {
    readonly testId: string | null;
    readonly browser: string;
    readonly width: number;
  };
  readonly screenshot: boolean;
  readonly resolved: {
    readonly at: Date;
    readonly byId: string;
    readonly byRole: SupportRole;
    readonly note: string | null;
  } | null;
  readonly messages: readonly AdminMessage[];
};

const idSchema = z.uuid();
const subjectSchema = z.enum(SUPPORT_SUBJECTS).catch("other");
const statusSchema = z.enum(TICKET_STATUSES).catch("open");
const roleSchema = z.enum(["student", "admin"]).catch("admin");
const kindSchema = z.enum(["student", "admin", "event"]).catch("event");
const eventSchema = z.enum(["in-progress", "resolved", "reopened"]).nullable().catch(null);

type TicketRow = typeof supportTickets.$inferSelect;
type MessageRow = typeof ticketMessages.$inferSelect;

function rowShown(row: TicketRow): AdminTicketRow {
  return {
    ...{ id: row.id, number: row.number, studentId: row.studentId, title: row.title },
    ...{ subject: subjectSchema.parse(row.subject), status: statusSchema.parse(row.status) },
    ...{ openedAt: row.openedAt, resolvedAt: row.status === "resolved" ? row.resolvedAt : null },
    context: { page: row.page, testTitle: row.testTitle, question: row.question },
  };
}

function whereOf(filter: AdminTicketFilter): SQL | undefined {
  return and(
    filter.status === undefined ? undefined : eq(supportTickets.status, filter.status),
    filter.subject === undefined ? undefined : eq(supportTickets.subject, filter.subject),
    filter.studentId === undefined ? undefined : eq(supportTickets.studentId, filter.studentId),
  );
}

/** Open and In progress oldest first, then resolved ones by when they were resolved, newest first. */
const UNRESOLVED_FIRST = sql`(${supportTickets.status} = 'resolved')`;
const NEWEST_RESOLVED = sql`(CASE WHEN ${supportTickets.status} = 'resolved' THEN ${supportTickets.resolvedAt} END) DESC NULLS LAST`;

/** Every ticket the filter lets through, in the Support page's order (story 253). */
export async function adminTickets(
  db: Executor,
  filter: AdminTicketFilter,
): Promise<readonly AdminTicketRow[]> {
  if (filter.studentId !== undefined && !idSchema.safeParse(filter.studentId).success) return [];
  const rows = await db
    .select()
    .from(supportTickets)
    .where(whereOf(filter))
    .orderBy(
      UNRESOLVED_FIRST,
      NEWEST_RESOLVED,
      asc(supportTickets.openedAt),
      asc(supportTickets.number),
    );
  return rows.map(rowShown);
}

/**
 * The ticket that has waited longest of those Open or In progress, for the admin Overview's
 * "Needs you today" (story 181); null when none waits.
 */
export async function oldestOpenTicket(db: Executor): Promise<AdminTicketRow | null> {
  const [row] = await db
    .select()
    .from(supportTickets)
    .where(ne(supportTickets.status, "resolved"))
    .orderBy(asc(supportTickets.openedAt), asc(supportTickets.number))
    .limit(1);
  return row === undefined ? null : rowShown(row);
}

function messageShown(row: MessageRow): AdminMessage {
  const kind = kindSchema.parse(row.kind);
  return {
    ...{ id: row.id, kind, event: kind === "event" ? eventSchema.parse(row.event) : null },
    ...{ byId: row.byId, byRole: roleSchema.parse(row.byRole), text: row.text, at: row.createdAt },
  };
}

function resolvedOf(row: TicketRow): AdminTicket["resolved"] {
  if (row.status !== "resolved" || row.resolvedAt === null || row.resolvedById === null)
    return null;
  return {
    ...{ at: row.resolvedAt, byId: row.resolvedById },
    ...{ byRole: roleSchema.parse(row.resolvedByRole), note: row.resolvedNote },
  };
}

/** One ticket with its whole conversation, as an Admin sees it (stories 254 to 256); null if none. */
export async function adminTicket(db: Executor, number: number): Promise<AdminTicket | null> {
  if (!Number.isSafeInteger(number)) return null;
  const [row] = await db.select().from(supportTickets).where(eq(supportTickets.number, number));
  if (row === undefined) return null;
  const messages = await db
    .select()
    .from(ticketMessages)
    .where(eq(ticketMessages.ticketId, row.id))
    .orderBy(ticketMessages.createdAt, ticketMessages.id);
  const head = rowShown(row);
  return {
    ...head,
    context: {
      ...head.context,
      ...{ testId: row.testId, browser: row.browser, width: row.width },
    },
    screenshot: row.screenshotFileId !== null,
    resolved: resolvedOf(row),
    messages: messages.map(messageShown),
  };
}
