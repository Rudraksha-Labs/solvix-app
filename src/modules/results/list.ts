import type { Executor } from "@/lib/db";
import type { TestKind, TestModule } from "@/lib/test-format";
import { finishedAttemptsPage, submittedOrder, type SubmittedAttempt } from "@/modules/attempts";
import { attemptMarking } from "@/modules/marking";

import { attemptNumbers, type AttemptNumber } from "./compare";
import { figureOf } from "./taken";

/**
 * The Results page's lists (ticket 34; stories 137, 139 and 270; decision 131): a Student's own
 * Results of one Test Kind, newest first, a page at a time, optionally of one Module. Every
 * Attempt is its own row, so a Test taken twice is listed twice. Each row carries the figure its
 * Result shows, worked out the same way: the estimated Band Score where the Result has one, else
 * right of total; a Writing Module Mock's band once its Marking is ready, or that it is still
 * being prepared; a Writing Result without Marking shows its Model Answer.
 */

/** How many Results each box shows at a time. */
export const RESULTS_PER_PAGE = 10;

export type ListFigure =
  | { readonly kind: "score"; readonly right: number; readonly total: number }
  | { readonly kind: "band"; readonly band: number }
  | { readonly kind: "marking"; readonly state: "preparing" | "delayed" }
  | { readonly kind: "model-answer" };

export type ResultRow = {
  readonly attemptId: string;
  readonly title: string;
  readonly module: TestModule;
  readonly kind: TestKind;
  readonly submittedAt: Date;
  readonly secondsTaken: number;
  readonly figure: ListFigure;
  /** "attempt 2 of 2" for a Test taken more than once (ticket 35); null when taken once. */
  readonly attempt: AttemptNumber | null;
};

export type ResultsPage = {
  readonly total: number;
  /** The page shown, from 1; a page past the end shows the last. */
  readonly page: number;
  readonly pages: number;
  readonly rows: readonly ResultRow[];
};

export type ResultsPageInput = {
  readonly studentId: string;
  /** One Test Kind, or null for both (an Admin's view of a Student, ticket 40). */
  readonly kind: TestKind | null;
  readonly module: TestModule | null;
  readonly page: number;
  /** How many to a page; RESULTS_PER_PAGE when not given (decision 186: a box shows five). */
  readonly size?: number;
  /** Only Results whose Test's title contains this, in any case, as text (decision 186). */
  readonly query?: string;
};

async function writingFigure(db: Executor, done: SubmittedAttempt, at: Date): Promise<ListFigure> {
  if (done.kind === "express" || done.copy.result.writingMarking === "none")
    return { kind: "model-answer" };
  const marking = await attemptMarking(db, done.attemptId, at);
  if (marking?.state === "ready") return { kind: "band", band: marking.band };
  return { kind: "marking", state: marking?.state ?? "preparing" };
}

async function figureFor(db: Executor, done: SubmittedAttempt, at: Date): Promise<ListFigure> {
  if (done.module === "writing") return writingFigure(db, done, at);
  const figure = figureOf(done);
  if (figure === null) return { kind: "model-answer" };
  if (figure.band !== null) return { kind: "band", band: figure.band };
  return { kind: "score", right: figure.right, total: figure.total };
}

type Numbers = ReadonlyMap<string, AttemptNumber>;

function attemptOf(numbers: Numbers, attemptId: string): AttemptNumber | null {
  const found = numbers.get(attemptId);
  return found === undefined || found.of < 2 ? null : found;
}

async function rowOf(
  db: Executor,
  done: SubmittedAttempt,
  context: { readonly at: Date; readonly numbers: Numbers },
): Promise<ResultRow> {
  const { at } = context;
  return {
    ...{ attemptId: done.attemptId, title: done.test.title, module: done.module },
    ...{ kind: done.kind, submittedAt: done.submittedAt },
    secondsTaken: Math.round((done.submittedAt.getTime() - done.startedAt.getTime()) / 1000),
    figure: await figureFor(db, done, at),
    attempt: attemptOf(context.numbers, done.attemptId),
  };
}

const sizeOf = (input: ResultsPageInput): number =>
  input.size !== undefined && Number.isInteger(input.size) && input.size > 0
    ? input.size
    : RESULTS_PER_PAGE;

const pagesOf = (total: number, size: number): number => Math.max(1, Math.ceil(total / size));

/** The furthest any Student's Results are read in one go, to search their titles. */
const SEARCHED_MAX = 10_000;

async function pageAt(db: Executor, input: ResultsPageInput, page: number) {
  const size = sizeOf(input);
  return finishedAttemptsPage(db, {
    ...{ studentId: input.studentId, kind: input.kind, module: input.module },
    ...{ offset: (page - 1) * size, limit: size },
  });
}

const folded = (text: string): string => text.toLocaleLowerCase().replace(/\s+/g, " ").trim();

/**
 * A search reads the Student's Results of that kind and Module, newest first, and keeps those
 * whose Test's title contains the search; then the page asked for.
 */
async function searchedAt(db: Executor, input: ResultsPageInput, page: number, query: string) {
  const all = await finishedAttemptsPage(db, {
    ...{ studentId: input.studentId, kind: input.kind, module: input.module },
    ...{ offset: 0, limit: SEARCHED_MAX },
  });
  const found = all.attempts.filter((done) => folded(done.test.title).includes(query));
  const size = sizeOf(input);
  return { total: found.length, attempts: found.slice((page - 1) * size, page * size) };
}

function readAt(db: Executor, input: ResultsPageInput, page: number) {
  const query = folded(input.query ?? "");
  return query === "" ? pageAt(db, input, page) : searchedAt(db, input, page, query);
}

/** The page asked for, or the last one when it is past the end, with how many pages there are. */
async function foundPage(db: Executor, input: ResultsPageInput) {
  const asked = Number.isInteger(input.page) && input.page > 1 ? input.page : 1;
  const first = await readAt(db, input, asked);
  const pages = pagesOf(first.total, sizeOf(input));
  if (asked <= pages) return { found: first, page: asked, pages };
  return { found: await readAt(db, input, pages), page: pages, pages };
}

/** One page of the Student's own Results of one kind, newest first. */
export async function resultsPage(
  db: Executor,
  input: ResultsPageInput,
  at: Date,
): Promise<ResultsPage> {
  const [{ found, page, pages }, order] = await Promise.all([
    foundPage(db, input),
    submittedOrder(db, input.studentId),
  ]);
  const rows = await Promise.all(
    found.attempts.map((done) => rowOf(db, done, { at, numbers: attemptNumbers(order) })),
  );
  return { total: found.total, page, pages, rows };
}
