import { and, count, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";
import {
  SUPPORT_SUBJECTS,
  ticketHref,
  type SupportSubject,
  type TicketStatus,
} from "@/lib/forms/support";
import {
  readAddress,
  uploaderOrAdmin,
  type FileStorage,
  type ReadAddress,
  type Uploader,
} from "@/modules/files";
import { markReadWhere } from "@/modules/notifications";

import { supportTickets, ticketMessages } from "./tables";

/**
 * Reading tickets on the Student's side (ticket 41; stories 169, 171, 172 and 271; decision
 * 132): the Student's own tickets and one of them, with every Admin reply, change of status and
 * resolution signed "Solvix Support". What leaves here for a Student never carries an Admin's id
 * or name, only "you" or "support". A short-lived address for a screenshot, for its Student or
 * an Admin; the count of open tickets for the admin menu.
 */

/** Who did something, as the Student sees it. */
export type ShownBy = "you" | "support";
export type TicketEvent = "in-progress" | "resolved" | "reopened";

export type StudentMessage = {
  readonly id: string;
  readonly kind: "mine" | "support" | "event";
  readonly event: TicketEvent | null;
  readonly by: ShownBy;
  readonly text: string;
  readonly at: Date;
};

export type StudentTicketRow = {
  readonly id: string;
  readonly number: number;
  readonly subject: SupportSubject;
  readonly status: TicketStatus;
  readonly title: string;
  readonly openedAt: Date;
  readonly last: { readonly by: ShownBy; readonly text: string };
};

export type StudentTicket = Omit<StudentTicketRow, "last"> & {
  readonly context: {
    readonly page: string;
    readonly testTitle: string | null;
    readonly question: number | null;
    readonly browser: string;
    readonly width: number;
  };
  readonly screenshot: boolean;
  readonly resolved: {
    readonly at: Date;
    readonly by: ShownBy;
    readonly note: string | null;
  } | null;
  readonly messages: readonly StudentMessage[];
};

const idSchema = z.uuid();
const subjectSchema = z.enum(SUPPORT_SUBJECTS).catch("other");
const statusSchema = z.enum(["open", "in-progress", "resolved"]).catch("open");
const eventSchema = z.enum(["in-progress", "resolved", "reopened"]).nullable().catch(null);

type TicketRow = typeof supportTickets.$inferSelect;
type MessageRow = typeof ticketMessages.$inferSelect;

const byOf = (role: string): ShownBy => (role === "student" ? "you" : "support");

function messageShown(row: MessageRow): StudentMessage {
  const kind = row.kind === "event" ? "event" : row.byRole === "student" ? "mine" : "support";
  const event = kind === "event" ? eventSchema.parse(row.event) : null;
  return { id: row.id, kind, event, by: byOf(row.byRole), text: row.text, at: row.createdAt };
}

function headOf(row: TicketRow) {
  return {
    ...{ id: row.id, number: row.number, title: row.title, openedAt: row.openedAt },
    ...{ subject: subjectSchema.parse(row.subject), status: statusSchema.parse(row.status) },
  };
}

function resolvedOf(row: TicketRow): StudentTicket["resolved"] {
  if (row.status !== "resolved" || row.resolvedAt === null) return null;
  return { at: row.resolvedAt, by: byOf(row.resolvedByRole ?? "admin"), note: row.resolvedNote };
}

function ticketShown(row: TicketRow, messages: readonly MessageRow[]): StudentTicket {
  return {
    ...headOf(row),
    context: {
      ...{ page: row.page, testTitle: row.testTitle, question: row.question },
      ...{ browser: row.browser, width: row.width },
    },
    screenshot: row.screenshotFileId !== null,
    resolved: resolvedOf(row),
    messages: messages.map(messageShown),
  };
}

/** The last thing said on each ticket (events left out), by ticket. */
async function lastWords(db: Executor, ticketIds: readonly string[]) {
  const rows = await db
    .selectDistinctOn([ticketMessages.ticketId], {
      ticketId: ticketMessages.ticketId,
      byRole: ticketMessages.byRole,
      text: ticketMessages.text,
    })
    .from(ticketMessages)
    .where(and(inArray(ticketMessages.ticketId, [...ticketIds]), ne(ticketMessages.kind, "event")))
    .orderBy(ticketMessages.ticketId, desc(ticketMessages.createdAt), desc(ticketMessages.id));
  return new Map(rows.map((row) => [row.ticketId, { by: byOf(row.byRole), text: row.text }]));
}

/** The Student's own tickets, newest first (story 169). */
export async function studentTickets(
  db: Executor,
  studentId: string,
): Promise<readonly StudentTicketRow[]> {
  if (!idSchema.safeParse(studentId).success) return [];
  const rows = await db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.studentId, studentId))
    .orderBy(desc(supportTickets.openedAt), desc(supportTickets.number));
  if (rows.length === 0) return [];
  const last = await lastWords(
    db,
    rows.map((row) => row.id),
  );
  return rows.map((row) => ({ ...headOf(row), last: last.get(row.id) ?? { by: "you", text: "" } }));
}

async function ownRow(db: Executor, studentId: string, number: number) {
  if (!idSchema.safeParse(studentId).success || !Number.isSafeInteger(number)) return null;
  const [row] = await db
    .select()
    .from(supportTickets)
    .where(and(eq(supportTickets.number, number), eq(supportTickets.studentId, studentId)));
  return row ?? null;
}

/** One of the Student's own tickets with its conversation (story 169); null for anyone else's. */
export async function studentTicket(
  db: Executor,
  studentId: string,
  number: number,
): Promise<StudentTicket | null> {
  const row = await ownRow(db, studentId, number);
  if (row === null) return null;
  const messages = await db
    .select()
    .from(ticketMessages)
    .where(eq(ticketMessages.ticketId, row.id))
    .orderBy(ticketMessages.createdAt, ticketMessages.id);
  return ticketShown(row, messages);
}

/**
 * The Student opening their ticket (story 171): its conversation, with what Solvix Support said
 * marked read, and the notifications about it marked read too.
 */
export async function readTicket(
  db: Executor,
  studentId: string,
  number: number,
  at: Date,
): Promise<StudentTicket | null> {
  const ticket = await studentTicket(db, studentId, number);
  if (ticket === null) return null;
  await db
    .update(ticketMessages)
    .set({ readByStudentAt: at })
    .where(and(eq(ticketMessages.ticketId, ticket.id), isNull(ticketMessages.readByStudentAt)));
  await markReadWhere(db, studentId, { kind: "support", link: ticketHref(number) }, at);
  return ticket;
}

/** How many tickets are Open or In progress: the admin menu's count and the Overview's. */
export async function openTicketCount(db: Executor): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(supportTickets)
    .where(ne(supportTickets.status, "resolved"));
  return row?.n ?? 0;
}

/**
 * A short-lived address to read a ticket's screenshot (story 172): for the Student whose ticket
 * it is and for an Admin; null for anyone else, a ticket without one, or an unknown number.
 */
export async function screenshotAddress(
  db: Executor,
  storage: FileStorage,
  input: { readonly number: number; readonly reader: Uploader; readonly at: Date },
): Promise<ReadAddress | null> {
  if (!Number.isSafeInteger(input.number)) return null;
  const [row] = await db
    .select({ studentId: supportTickets.studentId, fileId: supportTickets.screenshotFileId })
    .from(supportTickets)
    .where(eq(supportTickets.number, input.number));
  const { reader } = input;
  if (
    row === undefined ||
    row.fileId === null ||
    (reader.role !== "admin" && row.studentId !== reader.userId)
  )
    return null;
  return readAddress(db, storage, {
    fileId: row.fileId,
    at: input.at,
    mayRead: uploaderOrAdmin(reader),
  });
}
