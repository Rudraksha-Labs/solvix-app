import { eq } from "drizzle-orm";
import { z } from "zod";

import type { Database, Executor } from "@/lib/db";
import {
  replyEntry,
  resolveNote,
  ticketHref,
  ticketNumber,
  type TicketStatus,
} from "@/lib/forms/support";
import { TEXT_MAX as NOTICE_MAX } from "@/lib/forms/notifications";
import { notify } from "@/modules/notifications";

import {
  mayChangeStatus,
  mayReply,
  noticeWords,
  type StatusChange,
  type SupportRole,
} from "./rules";
import { supportTickets, ticketMessages } from "./tables";

/**
 * Replies and changes of status (ticket 41; stories 170, 171, 255, 256 and 271; decisions 129
 * and 132), for a Student on their own ticket and for an Admin on any (ticket 42 calls the same
 * functions). Each is checked against the status rules under a row lock, written as a Ticket
 * message with who and when, and, when an Admin did it, told to the Student in a notification
 * signed "Solvix Support". The records keep which Admin; the notification never names them.
 */

/** Who is acting: a Student (only on their own tickets) or an Admin. */
export type SupportActor = { readonly id: string; readonly role: SupportRole };

export type ChangeResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "invalid" | "not-found" | "refused" };

const OK = { ok: true } as const;
const INVALID = { ok: false, reason: "invalid" } as const;
const NOT_FOUND = { ok: false, reason: "not-found" } as const;
const REFUSED = { ok: false, reason: "refused" } as const;
const idSchema = z.uuid();
const statusSchema = z.enum(["open", "in-progress", "resolved"]);

type Locked = {
  readonly number: number;
  readonly studentId: string;
  readonly status: TicketStatus;
};

/** The ticket, locked for this change, when the actor may reach it. */
async function lockTicket(tx: Executor, actor: SupportActor, ticketId: string) {
  const [row] = await tx
    .select({
      number: supportTickets.number,
      studentId: supportTickets.studentId,
      status: supportTickets.status,
    })
    .from(supportTickets)
    .where(eq(supportTickets.id, ticketId))
    .for("update");
  if (row === undefined) return null;
  if (actor.role === "student" && row.studentId !== actor.id) return null;
  return { ...row, status: statusSchema.parse(row.status) } satisfies Locked;
}

type News = { readonly title: string; readonly text: string };

/** Tells the Student what Solvix Support did; never the Admin's name (decision 132). */
async function tellStudent(tx: Executor, ticket: Locked, news: News, at: Date) {
  await notify(
    tx,
    ticket.studentId,
    { kind: "support", ...news, link: ticketHref(ticket.number) },
    at,
  );
}

function replyNews(number: number): News {
  return {
    title: `Solvix Support replied to ${ticketNumber(number)}`,
    text: "Open the ticket to read the reply.",
  };
}

/** Add a reply (stories 170 and 255): a Student while it is not resolved, an Admin at any time. */
export async function replyToTicket(
  db: Database,
  actor: SupportActor,
  entry: unknown,
  at: Date,
): Promise<ChangeResult> {
  const parsed = replyEntry.safeParse(entry);
  if (!parsed.success || !idSchema.safeParse(actor.id).success) return INVALID;
  const { ticketId, text } = parsed.data;
  return db.transaction(async (tx): Promise<ChangeResult> => {
    const ticket = await lockTicket(tx, actor, ticketId);
    if (ticket === null) return NOT_FOUND;
    if (!mayReply(ticket.status, actor.role)) return REFUSED;
    await tx.insert(ticketMessages).values({
      ...{ ticketId, kind: actor.role, byId: actor.id, byRole: actor.role, text, createdAt: at },
    });
    if (actor.role === "admin") await tellStudent(tx, ticket, replyNews(ticket.number), at);
    return OK;
  });
}

const EVENTS = { "in-progress": "in-progress", resolved: "resolved", open: "reopened" } as const;

function statusNews(number: number, change: StatusChange): News {
  const id = ticketNumber(number);
  if (change.to === "in-progress")
    return {
      title: `Solvix Support is looking at ${id}`,
      text: "We marked your ticket in progress. We will reply on the ticket.",
    };
  if (change.to === "open")
    return { title: `Solvix Support reopened ${id}`, text: "Open the ticket to see why." };
  return {
    title: `Solvix Support resolved ${id}`,
    text: noticeWords(change.note ?? "", NOTICE_MAX) || "Open the ticket to see the note.",
  };
}

/** The ticket's new status and, for a resolution, who resolved it, when and the note. */
function statusRow(actor: SupportActor, change: StatusChange, at: Date) {
  if (change.to !== "resolved")
    return {
      status: change.to,
      resolvedById: null,
      resolvedByRole: null,
      resolvedAt: null,
      resolvedNote: null,
    };
  const note = actor.role === "admin" ? (change.note ?? "").trim() : null;
  return {
    status: "resolved",
    resolvedById: actor.id,
    resolvedByRole: actor.role,
    resolvedAt: at,
    resolvedNote: note,
  };
}

async function writeChange(
  tx: Executor,
  ids: { ticketId: string; actor: SupportActor },
  change: StatusChange,
  at: Date,
) {
  const { ticketId, actor } = ids;
  await tx
    .update(supportTickets)
    .set(statusRow(actor, change, at))
    .where(eq(supportTickets.id, ticketId));
  await tx.insert(ticketMessages).values({
    ...{ ticketId, kind: "event", event: EVENTS[change.to], byId: actor.id, byRole: actor.role },
    ...{ text: change.to === "resolved" ? (change.note ?? "").trim() : "", createdAt: at },
  });
}

/**
 * Change a ticket's status (stories 170 and 255): In progress by an Admin; resolved by an Admin
 * with a note or by the Student ("This is fixed"); reopened by either. An Admin's change tells
 * the Student.
 */
/** A note given that is not plain text of at most 500 characters (a blank one is the rules'). */
function badNote(change: StatusChange): boolean {
  if (change.to !== "resolved" || change.note === undefined || change.note.trim() === "")
    return false;
  return !resolveNote.safeParse(change.note).success;
}

export async function changeTicketStatus(
  db: Database,
  actor: SupportActor,
  input: { readonly ticketId: string; readonly change: StatusChange },
  at: Date,
): Promise<ChangeResult> {
  const ids = [input.ticketId, actor.id];
  if (!ids.every((id) => idSchema.safeParse(id).success) || badNote(input.change)) return INVALID;
  return db.transaction(async (tx): Promise<ChangeResult> => {
    const ticket = await lockTicket(tx, actor, input.ticketId);
    if (ticket === null) return NOT_FOUND;
    if (!mayChangeStatus(ticket.status, input.change, actor.role)) return REFUSED;
    await writeChange(tx, { ticketId: input.ticketId, actor }, input.change, at);
    if (actor.role === "admin")
      await tellStudent(tx, ticket, statusNews(ticket.number, input.change), at);
    return OK;
  });
}
