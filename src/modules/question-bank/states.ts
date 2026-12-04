import { eq } from "drizzle-orm";

import type { Database, Executor } from "@/lib/db";
import type { NotificationInput } from "@/lib/forms/notifications";
import { allStudentIds } from "@/modules/accounts";
import { notifyMany } from "@/modules/notifications";

import { versionProblems } from "./problems";
import { latestVersions } from "./reads";
import { tests } from "./tables";
import { lockedTest, record, type ChangeInput } from "./changes";
import { keptWork, unfinishedProblems } from "./work-rows";

/**
 * Publishing and hiding (stories 226 and 227). Publishing is refused, with every reason, while
 * the Test is incomplete (README section 11). The first publishing of a Test tells every Student
 * that new Tests are ready, once; the email goes to those who switched it on, through the queue
 * (`announce.ts`). Hiding stops new Attempts; those in progress finish and Results stay.
 */

export type PublishResult =
  | { readonly ok: true; readonly announced: boolean }
  | { readonly ok: false; readonly reason: "not_found" | "already_published" }
  | { readonly ok: false; readonly reason: "incomplete"; readonly problems: readonly string[] };

export type HideResult =
  { readonly ok: true } | { readonly ok: false; readonly reason: "not_found" | "not_published" };

/** The one notification of a Test's first publishing; the Test is its once-key. */
function newTestsNews(testId: string): NotificationInput {
  return {
    kind: "tests",
    title: "New Tests are ready",
    text: "A new Test is ready to take. Find it on the Tests page.",
    link: "/tests",
    onceKey: `tests:${testId}`,
  };
}

/**
 * Why the Test cannot be published; none when it can. Unfinished work in the form comes first
 * (ticket 29): while the form's work is not a whole Test, its problems are the reasons.
 */
async function problemsNow(tx: Executor, testId: string): Promise<readonly string[]> {
  const work = await keptWork(tx, testId);
  const unfinished = work === null ? null : unfinishedProblems(work);
  if (unfinished !== null) return unfinished;
  const latest = (await latestVersions(tx, [testId])).get(testId);
  if (latest === undefined) return ["it has no content"];
  return versionProblems(tx, latest, "publish");
}

/** Tells every Student once, the first time the Test is published; answers whether it did. */
async function announce(tx: Executor, input: ChangeInput, already: Date | null): Promise<boolean> {
  if (already !== null) return false;
  await tx.update(tests).set({ announcedAt: input.at }).where(eq(tests.id, input.testId));
  const students = await allStudentIds(tx);
  const told = await notifyMany(tx, students, newTestsNews(input.testId), input.at);
  if (!told.ok) throw new Error("The news of new Tests was not written.");
  return true;
}

/** Publish a Draft or Hidden Test that is complete (story 226). */
export async function publishTest(db: Database, input: ChangeInput): Promise<PublishResult> {
  return db.transaction(async (tx): Promise<PublishResult> => {
    const test = await lockedTest(tx, input.testId);
    if (test === null) return { ok: false, reason: "not_found" };
    if (test.state === "published") return { ok: false, reason: "already_published" };
    const problems = await problemsNow(tx, input.testId);
    if (problems.length > 0) return { ok: false, reason: "incomplete", problems };
    await tx
      .update(tests)
      .set({ state: "published", updatedAt: input.at })
      .where(eq(tests.id, input.testId));
    await record(tx, input, "published the Test");
    return { ok: true, announced: await announce(tx, input, test.announcedAt) };
  });
}

/** Hide a published Test (story 227): no new Attempt can start on it. */
export async function hideTest(db: Database, input: ChangeInput): Promise<HideResult> {
  return db.transaction(async (tx): Promise<HideResult> => {
    const test = await lockedTest(tx, input.testId);
    if (test === null) return { ok: false, reason: "not_found" };
    if (test.state !== "published") return { ok: false, reason: "not_published" };
    await tx
      .update(tests)
      .set({ state: "hidden", updatedAt: input.at })
      .where(eq(tests.id, input.testId));
    await record(tx, input, "hid the Test");
    return { ok: true };
  });
}
