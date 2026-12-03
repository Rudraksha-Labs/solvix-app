import { z } from "zod";

import { isNotObject, oneOf, problem, strict, text, whole } from "./fields";
import { listeningSchema } from "./listening";
import { wholeTestRules } from "./numbering";
import { readingSchema } from "./reading";
import { speakingSchema } from "./speaking";
import { MODULES, TEST_KINDS, type TestModule } from "./words";
import { writingSchema } from "./writing";

/**
 * The Standard Test Format, version 2 (`docs/solvix-test-format/README.md`; ADR 0009): the one
 * definition of a Test's shape in code. Import, the entry form, the test screens, the marker and
 * export all use it. Where this and the README differ, the README is right.
 */

/** README section 4: the top of every Test. */
const TOP = {
  format: oneOf([1, 2], '"format" must be 2 (files written as 1 are still read)'),
  kind: oneOf(TEST_KINDS, `"kind" must be one of: ${TEST_KINDS.join(", ")}`),
  title: text("title", 120),
  minutes: whole(1, 180, '"minutes" must be a whole number from 1 to 180'),
};

const TOP_FIELDS = ["format", "module", "kind", "title", "minutes", ...MODULES];

/** A part for another Module is refused, naming it. */
function otherModules(module: TestModule): Record<string, string> {
  return Object.fromEntries(
    MODULES.filter((other) => other !== module).map((other) => [
      other,
      `this is a ${module} Test, so it must not have a "${other}" part`,
    ]),
  );
}

const readingTest = strict(
  { ...TOP, module: z.literal("reading"), reading: readingSchema },
  { misplaced: otherModules("reading"), allowed: TOP_FIELDS },
);

const listeningTest = strict(
  { ...TOP, module: z.literal("listening"), listening: listeningSchema },
  { misplaced: otherModules("listening"), allowed: TOP_FIELDS },
);

const writingTest = strict(
  { ...TOP, module: z.literal("writing"), writing: writingSchema },
  { misplaced: otherModules("writing"), allowed: TOP_FIELDS },
).superRefine((test, context) => {
  const order = test.writing.tasks.map((task) => task.task);
  if (test.kind === "module" && order.length === 2 && order.join() !== "1,2")
    problem(context, ["writing"], "a Module Test's tasks must be Task 1 first, then Task 2");
});

const speakingTest = strict(
  { ...TOP, module: z.literal("speaking"), speaking: speakingSchema },
  { misplaced: otherModules("speaking"), allowed: TOP_FIELDS },
).superRefine((test, context) => {
  if (test.format === 1) problem(context, [], 'a Speaking Test needs "format": 2');
});

const testShape = z.discriminatedUnion(
  "module",
  [readingTest, listeningTest, writingTest, speakingTest],
  {
    error: (issue) =>
      isNotObject(issue.input)
        ? "must be an object written in { }"
        : `"module" must be one of: ${MODULES.join(", ")}`,
  },
);

/** A Test as written in its `test.json`, checked field for field. */
export const testFileSchema = testShape.superRefine(
  (value: unknown, context) => {
    wholeTestRules(value, context);
  },
  { when: () => true },
);

export type TestFile = z.infer<typeof testShape>;
export type ReadingTest = z.infer<typeof readingTest>;
export type ListeningTest = z.infer<typeof listeningTest>;
export type WritingTest = z.infer<typeof writingTest>;
export type SpeakingTest = z.infer<typeof speakingTest>;
