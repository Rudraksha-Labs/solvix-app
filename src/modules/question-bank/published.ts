import { and, asc, eq, inArray, sql } from "drizzle-orm";

import type { Executor } from "@/lib/db";
import {
  MODULES,
  sizeWords,
  TEST_KINDS,
  testMinutes,
  type TestKind,
  type TestModule,
} from "@/lib/test-format";

import type { Latest } from "./reads";
import { tests } from "./tables";
import { liveVersion } from "./versions";

/**
 * The published Tests as a Student's Tests page lists them (ticket 24; stories 63 and 69), in the
 * Question Bank's order: first published first. Only published Tests, each as its newest
 * complete version shows it (its title, length and size), so a Draft, a Hidden Test or a change
 * not finished yet never shows, nor a version whose recording was found broken (ticket 26). No
 * answers are in it.
 */
export type ListedTest = {
  readonly id: string;
  readonly title: string;
  readonly module: TestModule;
  readonly kind: TestKind;
  readonly minutes: number;
  /** "40 questions", "2 tasks". */
  readonly size: string;
};

/** In the Question Bank's order: first published first. */
const FIRST_PUBLISHED = [
  sql`${tests.announcedAt} asc nulls last`,
  asc(tests.createdAt),
  asc(tests.id),
];

/**
 * The published Tests with their details; only those named when `ids` is given (decision 186:
 * the Tests page asks for the few it shows).
 */
export async function publishedTests(
  db: Executor,
  ids?: readonly string[],
): Promise<readonly ListedTest[]> {
  if (ids?.length === 0) return [];
  const rows = await db
    .select({ id: tests.id })
    .from(tests)
    .where(
      and(
        eq(tests.state, "published"),
        ids === undefined ? undefined : inArray(tests.id, [...ids]),
      ),
    )
    .orderBy(...FIRST_PUBLISHED);
  const shown = await Promise.all(
    rows.map(async ({ id }) => ({ id, version: await liveVersion(db, id) })),
  );
  return shown.flatMap(({ id, version }) => (version === null ? [] : [{ id, ...listed(version) }]));
}

/** A published Test as the Tests page orders and searches them, before its details. */
export type IndexedTest = Pick<ListedTest, "id" | "title" | "module" | "kind">;

/**
 * Every published Test's id, Module, Test Kind and title, first published first, in one light
 * read (decision 186): the Tests page orders, searches and pages these, then asks for the details
 * of the few it shows. The title is the Test's newest.
 */
export async function publishedIndex(db: Executor): Promise<readonly IndexedTest[]> {
  const rows = await db
    .select({ id: tests.id, title: tests.title, module: tests.module, kind: tests.kind })
    .from(tests)
    .where(eq(tests.state, "published"))
    .orderBy(...FIRST_PUBLISHED);
  return rows.flatMap((row) => {
    const testModule = MODULES.find((item) => item === row.module);
    const kind = TEST_KINDS.find((item) => item === row.kind);
    return testModule === undefined || kind === undefined
      ? []
      : [{ ...row, module: testModule, kind }];
  });
}

/**
 * The details of Tests chosen from the index (Home's pick, Progress's next steps), in the same
 * places: one read for just these, so no page reads every Test to show one or two. A place with
 * no Test, or a Test no longer published, is null.
 */
export async function detailsFor(
  db: Executor,
  chosen: readonly (IndexedTest | null)[],
): Promise<readonly (ListedTest | null)[]> {
  const ids = [...new Set(chosen.flatMap((test) => (test === null ? [] : [test.id])))];
  const byId = new Map((await publishedTests(db, ids)).map((test) => [test.id, test]));
  return chosen.map((test) => (test === null ? null : (byId.get(test.id) ?? null)));
}

function listed({ test }: Latest): Omit<ListedTest, "id"> {
  const { title, module, kind } = test;
  return { title, module, kind, minutes: testMinutes(test), size: sizeWords(test) };
}
