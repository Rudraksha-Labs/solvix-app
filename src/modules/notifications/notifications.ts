import { and, count, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";
import {
  NOTIFICATION_KINDS,
  notificationSchema,
  type NotificationFilter,
  type NotificationKind,
} from "@/lib/forms/notifications";

import { notifications } from "./tables";

/**
 * What Solvix tells a Student (stories 48 to 50). Other modules write a notification here in one
 * call where the event happens; the bell's count and the list are read from here. Every read and
 * every change names the Student, so a Student reaches only their own.
 */

export type Notification = {
  readonly id: string;
  readonly kind: NotificationKind;
  readonly title: string;
  readonly text: string;
  readonly link: string;
  readonly createdAt: Date;
  readonly readAt: Date | null;
};

export type NotifyResult =
  { readonly ok: true; readonly written: boolean } | { readonly ok: false };

export type NotifyManyResult =
  { readonly ok: true; readonly written: number } | { readonly ok: false };

/** The most a page lists: far more than a Student gets in a few months. */
export const LIST_LENGTH = 200;
/** Rows written in one statement when many Students are told the same news. */
const BATCH = 1000;

const kindSchema = z.enum(NOTIFICATION_KINDS);
const idSchema = z.uuid();

type Row = typeof notifications.$inferSelect;

function shown(row: Row): Notification {
  return {
    id: row.id,
    kind: kindSchema.catch("allowance").parse(row.kind),
    title: row.title,
    text: row.text,
    link: row.link,
    createdAt: row.createdAt,
    readAt: row.readAt,
  };
}

/** The rows for these Students, written unless their once-key was used before; how many were. */
async function write(
  db: Executor,
  studentIds: readonly string[],
  input: z.output<typeof notificationSchema>,
  at: Date,
): Promise<number> {
  if (studentIds.length === 0) return 0;
  const rows = studentIds.map((studentId) => ({ ...input, studentId, createdAt: at }));
  const written = await db
    .insert(notifications)
    .values(rows)
    .onConflictDoNothing()
    .returning({ id: notifications.id });
  return written.length;
}

/**
 * Tell one Student something (story 50). The notification is checked first: a wrong one is
 * refused and nothing is written. With a once-key it is written at most once for this Student.
 */
export async function notify(
  db: Executor,
  studentId: string,
  input: unknown,
  at: Date = new Date(),
): Promise<NotifyResult> {
  const parsed = notificationSchema.safeParse(input);
  if (!parsed.success || !idSchema.safeParse(studentId).success) return { ok: false };
  return { ok: true, written: (await write(db, [studentId], parsed.data, at)) === 1 };
}

/** Tell many Students the same news (new Tests, the month's "started again"). */
export async function notifyMany(
  db: Executor,
  studentIds: readonly string[],
  input: unknown,
  at: Date = new Date(),
): Promise<NotifyManyResult> {
  const parsed = notificationSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  let written = 0;
  for (let start = 0; start < studentIds.length; start += BATCH) {
    written += await write(db, studentIds.slice(start, start + BATCH), parsed.data, at);
  }
  return { ok: true, written };
}

/** How many of this Student's notifications are unread: the bell's count (story 48). */
export async function unreadCount(db: Executor, studentId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(notifications)
    .where(and(eq(notifications.studentId, studentId), isNull(notifications.readAt)));
  return row?.n ?? 0;
}

/** This Student's notifications, newest first; only the unread ones when asked (story 49). */
export async function listNotifications(
  db: Executor,
  studentId: string,
  options: { readonly show?: NotificationFilter; readonly limit?: number } = {},
): Promise<readonly Notification[]> {
  const mine = eq(notifications.studentId, studentId);
  const rows = await db
    .select()
    .from(notifications)
    .where(options.show === "unread" ? and(mine, isNull(notifications.readAt)) : mine)
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(options.limit ?? LIST_LENGTH);
  return rows.map(shown);
}

/** The latest few, for the bell's panel on a computer (story 48). */
export async function latestNotifications(
  db: Executor,
  studentId: string,
  limit: number,
): Promise<readonly Notification[]> {
  return listNotifications(db, studentId, { limit });
}

/**
 * Mark one of this Student's notifications read (story 49). Answers false when it is not
 * theirs or not a notification at all; reading it again keeps the first time.
 */
export async function markRead(
  db: Executor,
  studentId: string,
  id: string,
  at: Date = new Date(),
): Promise<boolean> {
  if (!idSchema.safeParse(id).success) return false;
  const mine = and(eq(notifications.id, id), eq(notifications.studentId, studentId));
  await db
    .update(notifications)
    .set({ readAt: at })
    .where(and(mine, isNull(notifications.readAt)));
  const [row] = await db.select({ id: notifications.id }).from(notifications).where(mine);
  return row !== undefined;
}

/** "Mark all as read" (story 49): answers how many were unread. */
export async function markAllRead(
  db: Executor,
  studentId: string,
  at: Date = new Date(),
): Promise<number> {
  const marked = await db
    .update(notifications)
    .set({ readAt: at })
    .where(and(eq(notifications.studentId, studentId), isNull(notifications.readAt)))
    .returning({ id: notifications.id });
  return marked.length;
}

/**
 * Mark read this Student's unread notifications of one kind that point to one page (ticket 41:
 * opening a ticket reads the news about it). Answers how many were unread.
 */
export async function markReadWhere(
  db: Executor,
  studentId: string,
  where: { readonly kind: NotificationKind; readonly link: string },
  at: Date = new Date(),
): Promise<number> {
  const marked = await db
    .update(notifications)
    .set({ readAt: at })
    .where(
      and(
        eq(notifications.studentId, studentId),
        eq(notifications.kind, where.kind),
        eq(notifications.link, where.link),
        isNull(notifications.readAt),
      ),
    )
    .returning({ id: notifications.id });
  return marked.length;
}
