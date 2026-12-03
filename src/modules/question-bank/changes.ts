import { eq } from "drizzle-orm";
import { z } from "zod";

import { recordAdminAction } from "@/lib/admin-actions";
import type { Executor } from "@/lib/db";

import { tests } from "./tables";

/** What every Admin change to a Test shares: who, which Test and when, and its record line. */

export type ChangeInput = {
  readonly adminId: string;
  readonly testId: string;
  readonly at: Date;
};

const idSchema = z.uuid();

/** Locks the Test's row for the rest of the transaction, so changes to it run one at a time. */
export async function lockedTest(
  tx: Executor,
  testId: string,
): Promise<typeof tests.$inferSelect | null> {
  if (!idSchema.safeParse(testId).success) return null;
  const [row] = await tx.select().from(tests).where(eq(tests.id, testId)).for("update");
  return row ?? null;
}

/** One line of the Admin action record about this Test, in the change's own transaction. */
export async function record(tx: Executor, input: ChangeInput, what: string): Promise<void> {
  await recordAdminAction(tx, {
    adminId: input.adminId,
    subject: "test",
    subjectId: input.testId,
    what,
    at: input.at,
  });
}
