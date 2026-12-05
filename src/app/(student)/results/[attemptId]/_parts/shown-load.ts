import "server-only";

import { getDatabase } from "@/lib/db";
import { studentGoal } from "@/modules/accounts";
import { resultFeatureComesWith } from "@/modules/entitlements";
import type { ReadingResult, WritingResult } from "@/modules/results";

import type { ResultShown } from "./shown";
import type { WritingShown } from "./writing-shown";

/**
 * What a Result shows beside its marks, read on the server for the Student's own page and an
 * Admin's view of it (tickets 23, 31 and 40): the Student's target from their Goal, and the Tier
 * each locked feature comes with, named from the Settings and asked only when locked.
 */

export async function readingShown(result: ReadingResult, studentId: string): Promise<ResultShown> {
  const db = getDatabase();
  const [goal, band, explanations] = await Promise.all([
    studentGoal(db, studentId),
    result.locked.band ? resultFeatureComesWith(db, "bandScore") : null,
    result.locked.explanations ? resultFeatureComesWith(db, "explanations") : null,
  ]);
  return { result, target: goal?.targetBand ?? null, comesWith: { band, explanations } };
}

export async function writingShown(
  result: WritingResult,
  studentId: string,
): Promise<WritingShown> {
  const db = getDatabase();
  const [goal, marking, details] = await Promise.all([
    studentGoal(db, studentId),
    result.locked.marking ? resultFeatureComesWith(db, "writingMarking") : null,
    result.locked.detailed ? resultFeatureComesWith(db, "writingDetails") : null,
  ]);
  return { target: goal?.targetBand ?? null, comesWith: { marking, details } };
}
