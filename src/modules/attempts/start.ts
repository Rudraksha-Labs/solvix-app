import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import type { Database, Transaction } from "@/lib/db";
import type { BandTable } from "@/lib/forms/band-tables";
import {
  groupsOf,
  numbersUsed,
  questionCount,
  sectionCount,
  testMinutes,
  testSeconds,
  type QuestionType,
  type ReadingTest,
} from "@/lib/test-format";
import {
  mayStart,
  useAllowance as countAllowance,
  type EntitlementCopy,
  type StartDecision,
} from "@/modules/entitlements";
import { publishedTest, startVersion, type StartedVersion } from "@/modules/question-bank";
import { readSetting } from "@/modules/settings";

import { SOUND_CHECK_MS } from "./listening";
import {
  attemptInProgress,
  runningRow,
  takeable,
  type InProgress,
  type TakeableTest,
} from "./running";
import { attempts } from "./tables";

/**
 * The start page and starting an Attempt (stories 70 to 72 and 80; spec, Taking a test). Nothing
 * is recorded until the Student confirms; then, in one transaction: ask Entitlements, refuse a
 * second Attempt in progress, record the start, the length and the deadline, count the
 * allowance and the Test, and copy the entitlement into the Attempt.
 */

export type StartInput = {
  readonly studentId: string;
  readonly testId: string;
  readonly at: Date;
};

export type StartFacts = {
  readonly testId: string;
  readonly title: string;
  readonly module: TakeableTest["module"];
  readonly kind: ReadingTest["kind"];
  readonly minutes: number;
  /** How many passages, a Listening Test's parts, or a Writing Test's tasks. */
  readonly passages: number;
  readonly questions: number;
  /** The first passage's title, as the start page names it. */
  readonly passageTitle: string | null;
  /** Each group of questions: its Question Type and how many questions. */
  readonly parts: readonly { readonly type: QuestionType; readonly questions: number }[];
  /** A Writing Test's tasks (ticket 27): "Task 1" or none for an Express task, and its minimum. */
  readonly tasks: readonly StartTask[];
  readonly decision: StartDecision;
  readonly inProgress: InProgress | null;
};

export type StartTask = {
  readonly name: string | null;
  readonly minWords: number;
  /** Whether the task comes with a picture to describe. */
  readonly picture: boolean;
};

function tasksOf(test: TakeableTest): readonly StartTask[] {
  if (test.module !== "writing") return [];
  return test.writing.tasks.map((task) => ({
    name: test.kind === "module" ? `Task ${String(task.task)}` : null,
    minWords: task.minWords,
    picture: task.image !== undefined,
  }));
}

/** What the start page shows (story 70); null for a Test the Student cannot open. */
export async function startFacts(db: Database, input: StartInput): Promise<StartFacts | null> {
  const held = await publishedTest(db, input.testId);
  if (held === null || !takeable(held.test)) return null;
  const { test } = held;
  const [decision, inProgress] = await Promise.all([
    mayStart(db, { studentId: input.studentId, kind: test.kind, at: input.at }),
    attemptInProgress(db, input.studentId, input.at),
  ]);
  return {
    testId: held.testId,
    title: test.title,
    module: test.module,
    kind: test.kind,
    minutes: testMinutes(test),
    passages: sectionCount(test),
    questions: questionCount(test),
    passageTitle: test.module === "reading" ? (test.reading.passages[0]?.title ?? null) : null,
    // By question numbers, as the count above it: a "choose two" question is two (decision 248).
    parts: groupsOf(test).map((group) => ({ type: group.type, questions: numbersUsed(group) })),
    tasks: tasksOf(test),
    decision,
    inProgress,
  };
}

type Refusal = Exclude<StartDecision, { ok: true }>;

export type StartResult =
  | { readonly ok: true; readonly attemptId: string }
  | { readonly ok: false; readonly reason: "not_found" }
  | { readonly ok: false; readonly reason: "in_progress"; readonly attemptId: string }
  | Refusal;

/** Undoes the start's transaction, carrying the answer to give. */
class Refused extends Error {
  constructor(readonly result: StartResult) {
    super("The Attempt was not started.");
  }
}

type NewAttempt = StartInput & {
  readonly attemptId: string;
  readonly version: StartedVersion;
  readonly copy: EntitlementCopy;
};

/**
 * The band table the Result will use (ticket 23, story 138): the Module's table as it is now, for
 * a Module Mock whose copy includes the Band Score; otherwise none.
 */
async function bandTableFor(tx: Transaction, started: NewAttempt): Promise<BandTable | null> {
  const { copy } = started;
  const { module } = started.version.test;
  if (module !== "reading" && module !== "listening") return null;
  if (copy.kind !== "module" || !copy.result.bandScore) return null;
  const tables = await readSetting(tx, "bandTables");
  return tables[module];
}

/**
 * The deadline at the start: the length from now (ADR 0004). A Listening timer starts with its
 * recording (ticket 25), so until then the Attempt waits at most for the sound check.
 */
function firstDeadline(module: string, at: Date, seconds: number): Date {
  const wait = module === "listening" ? SOUND_CHECK_MS : seconds * 1000;
  return new Date(at.getTime() + wait);
}

/** Record the start, the length and the deadline, worked out from those two only (ADR 0004). */
async function recordStart(tx: Transaction, started: NewAttempt): Promise<void> {
  const { test } = started.version;
  const bandTable = await bandTableFor(tx, started);
  const seconds = testSeconds(test);
  await tx.insert(attempts).values({
    id: started.attemptId,
    studentId: started.studentId,
    testId: started.testId,
    versionId: started.version.versionId,
    module: test.module,
    kind: test.kind,
    startedAt: started.at,
    seconds,
    deadline: firstDeadline(test.module, started.at, seconds),
    entitlement: started.copy,
    bandTable,
  });
}

async function startIn(tx: Transaction, input: StartInput): Promise<StartResult> {
  const { studentId, at } = input;
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`attempt:${studentId}`}))`);
  const running = await runningRow(tx, studentId, at);
  if (running !== null) return { ok: false, reason: "in_progress", attemptId: running.id };
  return startTest(tx, input);
}

/** With no Attempt in progress: the Test's version, the allowance counted, the start recorded. */
async function startTest(tx: Transaction, input: StartInput): Promise<StartResult> {
  const { studentId, at } = input;
  const version = await startVersion(tx, input.testId);
  if (version === null || !takeable(version.test))
    throw new Refused({ ok: false, reason: "not_found" });
  const attemptId = randomUUID();
  const decision = await countAllowance(tx, { studentId, kind: version.test.kind, at, attemptId });
  if (!decision.ok) throw new Refused(decision);
  await recordStart(tx, { ...input, attemptId, version, copy: decision.copy });
  return { ok: true, attemptId };
}

/** Start an Attempt when the Student confirms (story 71). */
export async function startAttempt(db: Database, input: StartInput): Promise<StartResult> {
  try {
    return await db.transaction((tx) => startIn(tx, input));
  } catch (error) {
    if (error instanceof Refused) return error.result;
    throw error;
  }
}
