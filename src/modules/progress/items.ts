import type { Executor } from "@/lib/db";
import type { TestFile } from "@/lib/test-format";
import { finishedAttempts, type SubmittedAttempt } from "@/modules/attempts";
import { attemptMarking, type MarkingView } from "@/modules/marking";
import { markGroups } from "@/modules/objective-marking";
import { resultFigure } from "@/modules/results";

import type { ProgressItem, TypeTally } from "./figures";
import { STANDING_MODULES, type StandingModule } from "./standing";

/**
 * A Student's own Results as Progress items (ticket 36), newest first: each Result's figure and
 * band as its Result shows them (the entitlement copied at its start), its right answers by
 * Question Type, and a marked Writing Result's band and four Criteria. Another Student's
 * Attempts are never read.
 */

function isStandingModule(module: string): module is StandingModule {
  return STANDING_MODULES.some((item) => item === module);
}

/** Right answers by Question Type, in the order the types first appear. */
function byTypeOf(test: TestFile, answers: Readonly<Record<number, string>>): TypeTally[] {
  const tallies = new Map<TypeTally["type"], TypeTally>();
  for (const { group, marked } of markGroups(test, answers)) {
    const tally = tallies.get(group.type) ?? { type: group.type, right: 0, total: 0 };
    tallies.set(group.type, {
      ...tally,
      right: tally.right + (marked.right ? 1 : 0),
      total: tally.total + 1,
    });
  }
  return [...tallies.values()];
}

/** Each Criterion's band averaged over the tasks, by its place. */
function criteriaOf(view: Extract<MarkingView, { state: "ready" }>): number[] {
  const [first] = view.tasks;
  if (first === undefined) return [];
  return first.criteria.map(
    (_, index) =>
      view.tasks.reduce((sum, task) => sum + (task.criteria[index]?.band ?? 0), 0) /
      view.tasks.length,
  );
}

type Ready = Extract<MarkingView, { state: "ready" }>;

/** The ready Markings of the Writing Module Mocks, by Attempt. */
async function writingMarkings(
  db: Executor,
  done: readonly SubmittedAttempt[],
  at: Date,
): Promise<ReadonlyMap<string, Ready>> {
  const writing = done.filter((item) => item.module === "writing" && item.kind === "module");
  const pairs = await Promise.all(
    writing.map(
      async (item) => [item.attemptId, await attemptMarking(db, item.attemptId, at)] as const,
    ),
  );
  return new Map(pairs.flatMap(([id, view]) => (view?.state === "ready" ? [[id, view]] : [])));
}

function itemOf(done: SubmittedAttempt, marking: Ready | undefined): ProgressItem[] {
  const { module } = done;
  if (!isStandingModule(module)) return [];
  const figure = resultFigure(done);
  const writing = module === "writing";
  return [
    {
      ...{ attemptId: done.attemptId, testId: done.testId, title: done.test.title, module },
      ...{ kind: done.kind, startedAt: done.startedAt, submittedAt: done.submittedAt },
      figure: figure === null ? null : { right: figure.right, total: figure.total },
      band: writing ? (marking?.band ?? null) : (figure?.band ?? null),
      byType: writing ? [] : byTypeOf(done.test, done.answers),
      criteria: marking === undefined ? null : criteriaOf(marking),
    },
  ];
}

export async function progressItems(
  db: Executor,
  studentId: string,
  at: Date,
): Promise<readonly ProgressItem[]> {
  const done = await finishedAttempts(db, studentId);
  const markings = await writingMarkings(db, done, at);
  return done.flatMap((item) => itemOf(item, markings.get(item.attemptId)));
}
