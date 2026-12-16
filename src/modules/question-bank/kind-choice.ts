import { eq } from "drizzle-orm";

import type { Database, Executor } from "@/lib/db";
import { checkWork, fromTestFile, type ListeningWork, type Work } from "@/lib/test-form";
import { expressTests, type TestFile, type TestKind } from "@/lib/test-format";

import { lockedTest, record, type ChangeInput } from "./changes";
import { latestVersions } from "./reads";
import { repeatProblems } from "./repeats";
import { addVersion } from "./save";
import { tests, testWork } from "./tables";
import { keepWork, presentFiles } from "./work";
import { keepVersion } from "./work-version";
import { keptWork } from "./work-rows";

/**
 * Choosing at the end (decision 204; spec stories 22 to 30): a Listening Test made in the form
 * keeps its Test Kind open until the Admin chooses. "One Module Mock" keeps the Test as a Module
 * Mock; "Express Mocks" makes one Draft for each part, named "Title (Part 1)"… with its questions
 * numbered from 1, as an import of the same file would. The Test itself becomes the first.
 */

export type KindChoiceResult =
  | { readonly ok: true; readonly testIds: readonly string[] }
  | { readonly ok: false; readonly reason: "not_found" | "not_open" }
  | { readonly ok: false; readonly reason: "unfinished"; readonly problems: readonly string[] };

export type KindChoice = ChangeInput & { readonly kind: TestKind };

/** The work with its Test Kind chosen: closed, of that kind. */
function chosenWork(work: ListeningWork, kind: TestKind): Work {
  const { module, title, minutes, recording, parts } = work;
  return { module, kind, title, minutes, recording, parts };
}

function workOf(test: TestFile): Work {
  const work = fromTestFile(test);
  if (work === null) throw new Error("A part could not be opened in the form.");
  return work;
}

/** Another Express Mock of the file, as a new Draft carrying the first one's files. */
async function newDraft(
  tx: Executor,
  input: KindChoice & { readonly filesFrom: string },
  test: TestFile,
): Promise<string> {
  const values = { createdBy: input.adminId, createdAt: input.at, updatedAt: input.at };
  const [made] = await tx
    .insert(tests)
    .values({ module: test.module, kind: test.kind, title: test.title, state: "draft", ...values })
    .returning({ id: tests.id });
  if (made === undefined) throw new Error("The Express Mock was not saved.");
  const work = { content: workOf(test), savedBy: input.adminId, savedAt: input.at };
  await tx.insert(testWork).values({ testId: made.id, ...work });
  const { filesFrom, at } = input;
  await addVersion(tx, { testId: made.id, number: 1, content: test, at, filesFrom });
  await record(tx, { ...input, testId: made.id }, "made the Test from another's part");
  return made.id;
}

/** The Test itself becomes the first Test made, then each other one is a new Draft. */
async function madeTests(
  tx: Executor,
  input: KindChoice & { readonly test: { readonly id: string; readonly state: string } },
  made: readonly TestFile[],
): Promise<readonly string[]> {
  const [first, ...others] = made;
  if (first === undefined) throw new Error("Nothing was made.");
  await tx.update(tests).set({ kind: input.kind }).where(eq(tests.id, input.testId));
  await keepWork(tx, { ...input, work: workOf(first) });
  await keepVersion(tx, input.test, { ...input, work: workOf(first) });
  const filesFrom = (await latestVersions(tx, [input.testId])).get(input.testId)?.versionId ?? "";
  const ids = [input.testId];
  for (const test of others) ids.push(await newDraft(tx, { ...input, filesFrom }, test));
  return ids;
}

/** The Tests the choice makes, or why it cannot be made yet. */
async function testsToMake(
  tx: Executor,
  input: KindChoice,
  work: ListeningWork,
): Promise<readonly TestFile[] | { readonly problems: readonly string[] }> {
  const checked = checkWork(chosenWork(work, input.kind), await presentFiles(tx, input.testId));
  if (!checked.complete) return { problems: checked.problems };
  const split = expressTests(checked.test);
  if (!split.ok) return { problems: split.problems };
  const repeats = await repeatProblems(tx, split.tests, { testId: input.testId });
  return repeats.length > 0 ? { problems: repeats } : split.tests;
}

const choiceWords = (kind: TestKind, count: number): string =>
  kind === "module"
    ? "chose One Module Mock"
    : `made ${String(count)} Express Mocks from its parts`;

/** Choose one Module Mock, or Express Mocks, one for each part; answers the Tests made. */
export async function chooseListeningKind(
  db: Database,
  input: KindChoice,
): Promise<KindChoiceResult> {
  return db.transaction(async (tx): Promise<KindChoiceResult> => {
    const test = await lockedTest(tx, input.testId);
    const work = test === null ? null : await keptWork(tx, test.id);
    if (test === null || work === null) return { ok: false, reason: "not_found" };
    if (work.module !== "listening" || work.kindOpen !== true)
      return { ok: false, reason: "not_open" };
    const made = await testsToMake(tx, input, work);
    if ("problems" in made) return { ok: false, reason: "unfinished", problems: made.problems };
    const testIds = await madeTests(tx, { ...input, test }, made);
    await record(tx, input, choiceWords(input.kind, made.length));
    return { ok: true, testIds };
  });
}
