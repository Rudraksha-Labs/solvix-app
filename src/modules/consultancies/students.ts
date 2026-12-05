import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";

import { consultancies, consultancyLinks } from "./tables";

/**
 * The Admin's Students pages (ticket 40; stories 182 to 184 and 191): each Student's open link
 * (waiting or approved) with its Consultancy, for the list, its filter (a waiting Student is
 * found under the Consultancy they asked for) and the CSV; and every link a Student ever had,
 * for the history of actions on their page.
 */

const idSchema = z.uuid();

export type OpenLink = {
  readonly consultancyId: string;
  readonly consultancy: string;
  readonly state: "waiting" | "approved";
};

/** These Students' open links (or every Student's, for the filter); a Student with none is absent. */
export async function openLinksOf(
  db: Executor,
  studentIds: readonly string[] | null,
): Promise<ReadonlyMap<string, OpenLink>> {
  const ids = studentIds?.filter((id) => idSchema.safeParse(id).success) ?? null;
  if (ids?.length === 0) return new Map();
  const rows = await db
    .select({
      studentId: consultancyLinks.studentId,
      state: consultancyLinks.state,
      consultancyId: consultancies.id,
      consultancy: consultancies.name,
    })
    .from(consultancyLinks)
    .innerJoin(consultancies, eq(consultancies.id, consultancyLinks.consultancyId))
    .where(
      and(
        inArray(consultancyLinks.state, ["waiting", "approved"]),
        ids === null
          ? undefined
          : sql`${consultancyLinks.studentId} = any(${sql.param(ids)}::uuid[])`,
      ),
    );
  return new Map(
    rows.flatMap((row) =>
      row.state === "rejected"
        ? []
        : [
            [
              row.studentId,
              { consultancyId: row.consultancyId, consultancy: row.consultancy, state: row.state },
            ],
          ],
    ),
  );
}

/** Every link the Student ever had, rejected ones too: their history of actions reads them. */
export async function studentLinkIds(db: Executor, studentId: string): Promise<readonly string[]> {
  if (!idSchema.safeParse(studentId).success) return [];
  const rows = await db
    .select({ id: consultancyLinks.id })
    .from(consultancyLinks)
    .where(eq(consultancyLinks.studentId, studentId));
  return rows.map((row) => row.id);
}
