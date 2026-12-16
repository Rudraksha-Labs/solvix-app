import { z } from "zod";

import type { Database, Executor } from "@/lib/db";
import { checkTest, type TestFile } from "@/lib/test-format";

import { latestVersions } from "./reads";
import { repeatProblems } from "./repeats";
import { saveTestContent, type SaveContentResult } from "./versions";

/**
 * Each part's times, changed without the entry form (spec story 29; decision 204): an imported
 * Draft the form cannot hold still has its times fixed here. The new times are checked as the
 * format checks them and against No repeats, then kept as any change of content is, by the
 * version rule.
 */

export type PartTimes = { readonly from: string; readonly to: string };

type ListeningTest = Extract<TestFile, { module: "listening" }>;

async function listeningNow(db: Executor, testId: string): Promise<ListeningTest | null> {
  if (!z.uuid().safeParse(testId).success) return null;
  const latest = (await latestVersions(db, [testId])).get(testId);
  return latest?.test.module === "listening" ? latest.test : null;
}

/** Each part's start and end in the newest version; null for a Test that is not Listening. */
export async function listeningTimes(
  db: Executor,
  testId: string,
): Promise<readonly PartTimes[] | null> {
  const test = await listeningNow(db, testId);
  return test === null ? null : test.listening.parts.map(({ from, to }) => ({ from, to }));
}

/** The Test with each part's times replaced, checked by the format. */
function retimed(test: ListeningTest, times: readonly PartTimes[]) {
  const parts = test.listening.parts.map((part, index) => ({ ...part, ...times[index] }));
  return checkTest({ ...test, listening: { ...test.listening, parts } });
}

/** Changes every part's times at once; refused, keeping the old ones, with why. */
export async function changeListeningTimes(
  db: Database,
  input: {
    readonly adminId: string;
    readonly testId: string;
    readonly times: readonly PartTimes[];
    readonly at: Date;
  },
): Promise<SaveContentResult> {
  const test = await listeningNow(db, input.testId);
  if (test === null) return { ok: false, reason: "not_found" };
  const count = test.listening.parts.length;
  if (input.times.length !== count)
    return {
      ok: false,
      reason: "refused",
      problems: [`Give a start and an end for each of the ${String(count)} parts`],
    };
  const checked = retimed(test, input.times);
  if (!checked.ok) return { ok: false, reason: "refused", problems: checked.problems };
  const repeats = await repeatProblems(db, [checked.test], { testId: input.testId });
  if (repeats.length > 0) return { ok: false, reason: "refused", problems: repeats };
  return saveTestContent(db, { ...input, content: checked.test });
}
