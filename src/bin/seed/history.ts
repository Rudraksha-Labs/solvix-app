import { newCorrelationId } from "@/lib/logger";
import { saveAnswers, startAttempt, submitAttempt, type AnswerInput } from "@/modules/attempts";
import { queueMarking } from "@/modules/marking";

import {
  minutesAgo,
  studentOf,
  testOf,
  type DemoPeople,
  type DemoTests,
  type SeedDeps,
} from "./deps";

/**
 * The demo's history (ticket 45), every Attempt started, saved and submitted through Attempts as
 * a Student's would be, at times earlier today:
 * - the Basic Student took the Reading Express Test twice, 2 of 5 right and then 4 of 5, so its
 *   Result compares with last time;
 * - the Max Student handed in a Reading Module Test almost blank and then wrote both Writing
 *   tasks: the Writing Marking is queued for the worker, and a Writing band far from that low
 *   Reading band is flagged for an Admin (ticket 32).
 */

type Taking = {
  readonly studentId: string;
  readonly testId: string;
  /** Minutes before now that it starts; it is submitted ten minutes later. */
  readonly startedAgo: number;
  readonly answers: readonly AnswerInput[];
};

/** Save the answers, when there are any, at `at`. */
async function answered(deps: SeedDeps, attempt: Attempt, taking: Taking): Promise<void> {
  if (taking.answers.length === 0) return;
  const at = minutesAgo(deps, taking.startedAgo - 5);
  const saved = await saveAnswers(deps.db, { ...attempt, answers: taking.answers, at });
  if (!saved.ok) throw new Error(`A demo Attempt's answers were not saved: ${saved.reason}.`);
}

type Attempt = { readonly studentId: string; readonly attemptId: string };

/** One Attempt from start to submission; its id. */
async function taken(deps: SeedDeps, taking: Taking): Promise<string> {
  const started = await startAttempt(deps.db, {
    studentId: taking.studentId,
    testId: taking.testId,
    at: minutesAgo(deps, taking.startedAgo),
  });
  if (!started.ok) throw new Error(`A demo Attempt was not started: ${started.reason}.`);
  const attempt = { studentId: taking.studentId, attemptId: started.attemptId };
  await answered(deps, attempt, taking);
  const at = minutesAgo(deps, taking.startedAgo - 10);
  const submitted = await submitAttempt(deps.db, { ...attempt, at });
  if (!submitted.ok) throw new Error("A demo Attempt was not submitted.");
  return started.attemptId;
}

const RADIO = "Community radio";
const RIGHT = ["TRUE", "FALSE", "NOT GIVEN", "advertising", "bridges"];
const WRONG = ["FALSE", "TRUE", "TRUE", "music", "roads"];

/** Community radio's answers with the first `right` correct. */
function radioAnswers(right: number): AnswerInput[] {
  return RIGHT.map((value, index) => ({
    number: index + 1,
    value: index < right ? value : (WRONG[index] ?? ""),
  }));
}

const TASK_1 =
  "The chart shows the share of homes with internet access in three regions between 2000 and 2020. In every region the share rose, but the city grew fastest, reaching almost every home by 2020, while the hills stayed below half.";
const TASK_2 =
  "Many people now work from home for part of the week. In my view this is a positive change, because workers save time on travel and can plan their day. However, some people feel lonely, so companies should still bring teams together in the office from time to time.";

/** The Basic Student's Reading Express Test, taken twice: 2 of 5 right, then 4 of 5. */
async function retake(deps: SeedDeps, people: DemoPeople, tests: DemoTests): Promise<void> {
  const taking = { studentId: studentOf(people, "basic"), testId: testOf(tests, RADIO) };
  await taken(deps, { ...taking, startedAgo: 180, answers: radioAnswers(2) });
  await taken(deps, { ...taking, startedAgo: 90, answers: radioAnswers(4) });
}

/** The Max Student's blank Reading Module Test, then Writing, whose Marking is queued. */
async function flagged(deps: SeedDeps, people: DemoPeople, tests: DemoTests): Promise<number> {
  const studentId = studentOf(people, "max");
  const reading = testOf(tests, "City life, old and new");
  await taken(deps, { studentId, testId: reading, startedAgo: 300, answers: [] });
  const attemptId = await taken(deps, {
    studentId,
    testId: testOf(tests, "Academic Writing 1"),
    startedAgo: 120,
    answers: [
      { number: 1, value: TASK_1 },
      { number: 2, value: TASK_2 },
    ],
  });
  return queueMarking(deps, { studentId, attemptId, at: deps.now() }, newCorrelationId());
}

export async function demoHistory(
  deps: SeedDeps,
  people: DemoPeople,
  tests: DemoTests,
): Promise<void> {
  await retake(deps, people, tests);
  const queued = await flagged(deps, people, tests);
  deps.logger.info("seed: history ready", { attempts: 4, markingsQueued: queued });
}
