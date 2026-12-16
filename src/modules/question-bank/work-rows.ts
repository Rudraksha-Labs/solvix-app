import { eq, inArray } from "drizzle-orm";

import type { Executor } from "@/lib/db";
import { checkWork, workSchema, type Work } from "@/lib/test-form";

import { testWork, testWorkMedia } from "./tables";

/**
 * The entry form's kept work and files (ticket 29), read by the list, publishing and the form
 * itself. Work that no longer passes the form's schema is treated as none.
 */

/** The work kept for each of these Tests. */
export async function worksOf(
  db: Executor,
  testIds: readonly string[],
): Promise<ReadonlyMap<string, Work>> {
  if (testIds.length === 0) return new Map();
  const rows = await db
    .select({ testId: testWork.testId, content: testWork.content })
    .from(testWork)
    .where(inArray(testWork.testId, [...testIds]));
  return new Map(
    rows.flatMap((row) => {
      const parsed = workSchema.safeParse(row.content);
      return parsed.success ? [[row.testId, parsed.data] as const] : [];
    }),
  );
}

/** The work kept for one Test; null when there is none. */
export async function keptWork(db: Executor, testId: string): Promise<Work | null> {
  return (await worksOf(db, [testId])).get(testId) ?? null;
}

/** Whether a Listening Test's Test Kind is still to be chosen at the end (decision 204). */
export const kindIsOpen = (work: Work | null): boolean =>
  work?.module === "listening" && work.kindOpen === true;

/** What stops unfinished work being a Test: null when it is a whole value of the format. */
export function unfinishedProblems(work: Work): readonly string[] | null {
  const checked = checkWork(work, new Set());
  return checked.complete ? null : checked.problems;
}

export type WorkFile = {
  readonly name: string;
  readonly kind: "image" | "audio";
  readonly fileId: string;
};

/** The files uploaded from the form for this Test, by name. */
export async function workFiles(db: Executor, testId: string): Promise<readonly WorkFile[]> {
  const rows = await db
    .select({ name: testWorkMedia.name, kind: testWorkMedia.kind, fileId: testWorkMedia.fileId })
    .from(testWorkMedia)
    .where(eq(testWorkMedia.testId, testId));
  return rows.map((row) => ({ ...row, kind: row.kind === "image" ? "image" : "audio" }));
}
