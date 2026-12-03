import { and, asc, count, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";

import { consultancies, consultancyLinks } from "./tables";

/**
 * What an Admin reads about Consultancies (stories 196 and 197): the list with how many Students
 * joined with each code, one Consultancy, and its Students.
 */

export type ConsultancyListItem = {
  readonly id: string;
  readonly name: string;
  readonly contactPerson: string;
  readonly phone: string;
  readonly partnerCode: string;
  readonly codeActive: boolean;
  /** Students who joined with the code: their link waits or was approved. */
  readonly studentsJoined: number;
};

export type ConsultancyDetail = ConsultancyListItem & {
  readonly email: string;
  readonly note: string;
  /** A Student has entered the code (whatever became of the link), so it can never change. */
  readonly codeUsed: boolean;
};

export type ConsultancyLinkItem = {
  readonly studentId: string;
  readonly state: "waiting" | "approved";
  readonly partnerCode: string;
  readonly askedAt: Date;
  readonly decidedAt: Date | null;
};

/** The links that count as joined: waiting or approved, never a rejected one. */
const OPEN_STATES = ["waiting", "approved"] as const;

const idSchema = z.uuid();

/** How many Students joined with each code, by Consultancy. */
async function joinedCounts(db: Executor, ids: readonly string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ id: consultancyLinks.consultancyId, n: count() })
    .from(consultancyLinks)
    .where(
      and(
        inArray(consultancyLinks.consultancyId, [...ids]),
        inArray(consultancyLinks.state, [...OPEN_STATES]),
      ),
    )
    .groupBy(consultancyLinks.consultancyId);
  return new Map(rows.map((row) => [row.id, row.n]));
}

/** Every Consultancy by name, with its code, its state and how many Students joined (story 196). */
export async function listConsultancies(db: Executor): Promise<readonly ConsultancyListItem[]> {
  const rows = await db.select().from(consultancies).orderBy(asc(consultancies.name));
  const joined = await joinedCounts(
    db,
    rows.map((row) => row.id),
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    contactPerson: row.contactPerson,
    phone: row.phone,
    partnerCode: row.partnerCode,
    codeActive: row.codeActive,
    studentsJoined: joined.get(row.id) ?? 0,
  }));
}

/** True when any Student has entered this Consultancy's code. */
export async function codeUsed(db: Executor, consultancyId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: consultancyLinks.id })
    .from(consultancyLinks)
    .where(eq(consultancyLinks.consultancyId, consultancyId))
    .limit(1);
  return row !== undefined;
}

/** One Consultancy, for its page; null when the id is no Consultancy's. */
export async function consultancyDetail(
  db: Executor,
  id: string,
): Promise<ConsultancyDetail | null> {
  if (!idSchema.safeParse(id).success) return null;
  const [row] = await db.select().from(consultancies).where(eq(consultancies.id, id));
  if (row === undefined) return null;
  const [used, joined] = await Promise.all([codeUsed(db, id), joinedCounts(db, [id])]);
  return {
    id: row.id,
    name: row.name,
    contactPerson: row.contactPerson,
    phone: row.phone,
    email: row.email,
    note: row.note,
    partnerCode: row.partnerCode,
    codeActive: row.codeActive,
    codeUsed: used,
    studentsJoined: joined.get(id) ?? 0,
  };
}

/** The Students who joined with a Consultancy's code, waiting or approved, oldest first. */
export async function consultancyLinksOf(
  db: Executor,
  consultancyId: string,
): Promise<readonly ConsultancyLinkItem[]> {
  if (!idSchema.safeParse(consultancyId).success) return [];
  const rows = await db
    .select()
    .from(consultancyLinks)
    .where(
      and(
        eq(consultancyLinks.consultancyId, consultancyId),
        inArray(consultancyLinks.state, [...OPEN_STATES]),
      ),
    )
    .orderBy(asc(consultancyLinks.askedAt), asc(consultancyLinks.id));
  return rows.flatMap((row) =>
    row.state === "rejected"
      ? []
      : [
          {
            studentId: row.studentId,
            state: row.state,
            partnerCode: row.codeEntered,
            askedAt: row.askedAt,
            decidedAt: row.decidedAt,
          },
        ],
  );
}
