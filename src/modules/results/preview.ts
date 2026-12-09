import type { Executor } from "@/lib/db";
import type { TestFile } from "@/lib/test-format";
import type { FinishedAttempt } from "@/modules/attempts";
import { highestTierCopy, type EntitlementCopy } from "@/modules/entitlements";
import { readSetting } from "@/modules/settings";

import { resultOf, type ReadingResult } from "./result";
import { writingResult, type WritingResult } from "./writing";

/**
 * An Admin's preview of a Test (ticket 29, story 225): the Result a Student on the highest Tier
 * would see for these answers, built from the Test itself with no Attempt, nothing kept and no
 * allowance used. What that Tier's Result includes is read from the Settings now (ADR 0003); a
 * Module Mock's estimated Band Score comes from the band table as it is now. A Writing preview is
 * never Marked: no AI Provider is asked for a preview.
 */

export type PreviewInput = {
  readonly testId: string;
  readonly test: TestFile;
  readonly answers: Readonly<Record<number, string>>;
  readonly startedAt: Date;
  readonly submittedAt: Date;
};

type Submitted = Extract<FinishedAttempt, { state: "submitted" }>;

/** The id a preview Result carries in place of an Attempt's: nothing is kept under it. */
export const PREVIEW_ATTEMPT = "preview";

async function bandTableOf(db: Executor, test: TestFile): Promise<Submitted["bandTable"]> {
  if (test.kind !== "module" || (test.module !== "reading" && test.module !== "listening"))
    return null;
  const tables = await readSetting(db, "bandTables");
  return tables[test.module];
}

type Shown = { readonly copy: EntitlementCopy; readonly bandTable: Submitted["bandTable"] };

function asSubmitted(input: PreviewInput, { copy, bandTable }: Shown): Submitted {
  const { test } = input;
  return {
    ...{ state: "submitted", attemptId: PREVIEW_ATTEMPT, testId: input.testId, test },
    versionId: null,
    ...{ module: test.module, kind: test.kind, startedAt: input.startedAt },
    ...{ submittedAt: input.submittedAt, submittedBy: "student", answers: input.answers },
    ...{ copy, bandTable },
  };
}

/** The Result of a preview; null for a Module whose Result is not built in this Release. */
export async function previewResult(
  db: Executor,
  input: PreviewInput,
): Promise<ReadingResult | WritingResult | null> {
  const { test } = input;
  const [{ copy }, bandTable] = await Promise.all([
    highestTierCopy(db, test.kind),
    bandTableOf(db, test),
  ]);
  const done = asSubmitted(input, { copy, bandTable });
  if (test.module === "writing") return writingResult(done, test, null);
  if (test.module === "reading" || test.module === "listening") return resultOf(done, test);
  return null;
}
