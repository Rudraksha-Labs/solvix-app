import { eq } from "drizzle-orm";

import type { Database, Executor } from "@/lib/db";
import type { NotificationInput } from "@/lib/forms/notifications";
import { allStudentIds } from "@/modules/accounts";
import { KIND_CHOICE_PROBLEM } from "@/lib/test-form";
import { MODULES, TEST_KINDS, type TestKind, type TestModule } from "@/lib/test-format";
import { markReadWhere, notifyMany } from "@/modules/notifications";

import { versionProblems } from "./problems";
import { latestVersions } from "./reads";
import { repeatProblems } from "./repeats";
import { tests } from "./tables";
import { lockedTest, record, type ChangeInput } from "./changes";
import { keptWork, kindIsOpen, unfinishedProblems } from "./work-rows";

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

const MODULE_WORDS: Readonly<Record<TestModule, string>> = {
  reading: "Reading",
  listening: "Listening",
  writing: "Writing",
  speaking: "Speaking",
};
const KIND_WORDS: Readonly<Record<TestKind, string>> = {
  express: "Express Mock",
  module: "Module Mock",
};

type AnnouncedTest = {
  readonly id: string;
  readonly module: TestModule;
  readonly kind: TestKind;
  readonly title: string;
};

/** Where a Module's new-Test news points: that Module's Tests. */
function newTestsLink(module: TestModule): string {
  return `/tests?module=${module}`;
}

/** The title as plain words for the news: no markup signs or control characters, kept short. */
function plainTitle(title: string): string {
  return title.replace(/[<>\p{Cc}]/gu, "").slice(0, 200);
}

/**
 * The one notification of a Test's first publishing, naming its Module and Test Kind and
 * pointing to that Module's Tests (owner, 6 December 2026); the Test is its once-key.
 */
function newTestsNews(test: AnnouncedTest): NotificationInput {
  return {
    kind: "tests",
    title: `New ${MODULE_WORDS[test.module]} ${KIND_WORDS[test.kind]}`,
    text: `“${plainTitle(test.title)}” is ready to take.`,
    link: newTestsLink(test.module),
    onceKey: `tests:${test.id}`,
  };
}

/**
 * The Student opened one Module's Tests: its new-Test news is read, and leaves the badge
 * (owner, 6 December 2026). Answers how many were unread.
 */
export async function readNewTestsNews(
  db: Executor,
  studentId: string,
  module: TestModule,
  at: Date = new Date(),
): Promise<number> {
  return markReadWhere(db, studentId, { kind: "tests", link: newTestsLink(module) }, at);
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
  const repeats = await repeatProblems(tx, [latest.test], { testId });
  const choice = kindIsOpen(work) ? [KIND_CHOICE_PROBLEM] : [];
  return [...(await versionProblems(tx, latest, "publish")), ...repeats, ...choice];
}

/** The Test as its news names it; the database's checks keep the Module and Kind to the lists. */
function announced(test: typeof tests.$inferSelect): AnnouncedTest {
  const testModule = MODULES.find((name) => name === test.module);
  const kind = TEST_KINDS.find((name) => name === test.kind);
  if (testModule === undefined || kind === undefined) {
    throw new Error("The Test has no known Module.");
  }
  return { id: test.id, module: testModule, kind, title: test.title };
}

/** Tells every Student once, the first time the Test is published; answers whether it did. */
async function announce(
  tx: Executor,
  input: ChangeInput,
  test: typeof tests.$inferSelect,
): Promise<boolean> {
  if (test.announcedAt !== null) return false;
  await tx.update(tests).set({ announcedAt: input.at }).where(eq(tests.id, input.testId));
  const students = await allStudentIds(tx);
  const told = await notifyMany(tx, students, newTestsNews(announced(test)), input.at);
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
    return { ok: true, announced: await announce(tx, input, test) };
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
