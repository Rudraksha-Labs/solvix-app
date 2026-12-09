import type { Database } from "@/lib/db";
import type { JobContext } from "@/lib/entry";
import { errorFields } from "@/lib/logger";
import type { WritingTask } from "@/lib/test-format";
import { WRITING_CRITERIA } from "@/lib/writing";
import { finishedAttempt } from "@/modules/attempts";
import { readSetting } from "@/modules/settings";

import {
  arrangedChecklist,
  givenBands,
  markingsAgree,
  type Ordinal,
  type OtherBands,
} from "./agreement";
import { criterionBands, floorBand, taskBand, type CriterionBand, type FloorBand } from "./bands";
import {
  claimMarking,
  failMarking,
  markMarking,
  recordRun,
  releaseMarking,
  runsSoFar,
  type Claimed,
  type Given,
  type Run,
} from "./claim";
import { countFacts, type CountedFacts } from "./facts";
import { takeSlot } from "./pace";
import type { ChecklistRequest } from "./provider/checklist";
import { askChecklist, type MarkingOutcome, type ProviderDeps } from "./provider/port";
import { tellReady, type MailReady } from "./ready";
import { settleAttempt } from "./settle";
import { CHECKLIST_VERSION } from "./steady";

/**
 * Marking one task (tickets 31 and 32; spec, Writing Marking; ADR 0006 and 0008): code counts the
 * facts; an answer at the floor is given its band by rule without the AI Provider; otherwise the
 * provider in Settings, sent the task, its Model Answer and the answer, judges the whole answer
 * and then answers the checklist (one call per marking), twice, in two fixed arrangements, and a third time
 * when the two disagree or the Writing band is out of line, each call paced to the calls-a-minute
 * Setting; code turns the answers and the facts into bands. A failed try is tried again with growing waits, six tries
 * in all (five retries); then the Marking is Failed. The Student's text never reaches a log.
 */

/** The first try and five retries. */
export const MARKING_MAX_TRIES = 6;

export type MarkingDeps = {
  readonly db: Database;
  readonly provider: ProviderDeps;
  readonly now: () => Date;
  /** Waits for the paced slot; tests pass one that returns at once. */
  readonly sleep: (milliseconds: number) => Promise<void>;
  readonly mailReady: MailReady;
  /** The Student's latest Reading and Listening Module Mock bands (from Results). */
  readonly otherBands: (studentId: string) => Promise<OtherBands>;
  /** Queues these Markings again, for their third marking. */
  readonly markAgain: (markingIds: readonly string[], correlationId: string) => Promise<void>;
};

/** Thrown so the queue tries again later; it says nothing about the answer or the provider. */
export class MarkingNotYet extends Error {
  constructor() {
    super("The Marking could not be made; it will be tried again.");
    this.name = "MarkingNotYet";
  }
}

type Material = { readonly task: WritingTask; readonly answer: string; readonly title: string };

async function materialOf(db: Database, marking: Claimed): Promise<Material | null> {
  const done = await finishedAttempt(db, marking);
  if (done?.state !== "submitted" || done.test.module !== "writing") return null;
  const task = done.test.writing.tasks[marking.place - 1];
  if (task === undefined) return null;
  return { task, answer: done.answers[marking.place] ?? "", title: done.test.title };
}

function requestFor(marking: Claimed, material: Material, ordinal: Ordinal): ChecklistRequest {
  const comment = marking.depth === "detailed" && ordinal === 1;
  return {
    task: material.task.text,
    modelAnswer: material.task.modelAnswer,
    answer: material.answer,
    criteria: [...WRITING_CRITERIA[marking.task]],
    questions: arrangedChecklist(marking.task, ordinal).map(({ id, text }) => ({ id, text })),
    commentOn: comment ? [...WRITING_CRITERIA[marking.task]] : [],
  };
}

async function askPaced(deps: MarkingDeps, request: ChecklistRequest): Promise<MarkingOutcome> {
  const setting = await readSetting(deps.db, "aiProvider");
  if (setting === null) return { ok: false, problem: { kind: "not-set" } };
  const now = deps.now();
  const slot = await takeSlot(deps.db, setting.callsPerMinute, now);
  const wait = slot.getTime() - now.getTime();
  if (wait > 0) await deps.sleep(wait);
  return askChecklist(deps.db, request, deps.provider);
}

function floorGiven(marking: Claimed, facts: CountedFacts, floor: FloorBand): Given {
  const bands = WRITING_CRITERIA[marking.task].map((criterion) => ({
    ...{ criterion, band: floor.band, checklist: floor.band, caps: [] },
  }));
  return { facts, bands, taskBand: floor.band, floor: floor.reason, disagreed: false };
}

/** Each marking's bands for the four Criteria, from its checklist answers and the counted facts. */
type Marked = readonly (readonly CriterionBand[])[];

const bandValues = (bands: readonly CriterionBand[]): readonly number[] =>
  bands.map((item) => item.band);

/**
 * The bands given (ADR 0006; decision 112): of two markings that agree, the lower on each
 * Criterion; of three, the middle. Each given band is one marking's, kept with its own limits.
 */
function markedGiven(facts: CountedFacts, marked: Marked): Given {
  const given = givenBands(marked.map(bandValues));
  const bands = given.map((band, index) => {
    const from = marked.find((run) => run[index]?.band === band)?.[index];
    if (from === undefined) throw new Error("no marking gave this band");
    return from;
  });
  const [first = [], second = []] = marked.map(bandValues);
  const disagreed = marked.length > 1 && !markingsAgree(first, second);
  return { facts, bands, taskBand: taskBand(given), floor: null, disagreed };
}

type Fields = Readonly<Record<string, string | number>>;

const fieldsOf = (marking: Claimed): Fields => ({
  ...{ markingId: marking.id, attemptId: marking.attemptId },
  ...{ place: marking.place, tries: marking.tries },
});

/** A try that failed: let go to be tried again (thrown), or Failed after the last try. */
async function failedTry(
  deps: MarkingDeps,
  marking: Claimed,
  problem: string,
  context: JobContext,
): Promise<void> {
  const fields = { ...fieldsOf(marking), problem };
  if (marking.tries < MARKING_MAX_TRIES) {
    await releaseMarking(deps.db, marking.id, problem);
    context.logger.warn("marking not made, will try again", fields);
    throw new MarkingNotYet();
  }
  await failMarking(deps.db, marking.id, problem, deps.now());
  context.logger.error("marking failed after every try", fields);
}

/** The provider's marking as it is recorded: who marked it, its answers and its timings. */
function runOf(
  outcome: Extract<MarkingOutcome, { ok: true }>,
  made: { readonly ordinal: Ordinal; readonly startedAt: Date; readonly bands: CriterionBand[] },
): Run {
  return {
    ...{ ordinal: made.ordinal, provider: outcome.provider, model: outcome.model },
    ...{ checklistVersion: CHECKLIST_VERSION, overall: outcome.reply.overall },
    ...{ answers: outcome.reply.answers, bands: made.bands },
    ...{ startedAt: made.startedAt, milliseconds: outcome.milliseconds },
    comments:
      made.ordinal === 1 && outcome.reply.comments.length > 0 ? outcome.reply.comments : null,
  };
}

type Work = {
  readonly marking: Claimed;
  readonly material: Material;
  readonly facts: CountedFacts;
};

/** Asks the provider for one marking and records it; null when the try failed (and was let go). */
async function oneMarking(
  deps: MarkingDeps,
  work: Work,
  ordinal: Ordinal,
  context: JobContext,
): Promise<readonly CriterionBand[] | null> {
  const startedAt = deps.now();
  const outcome = await askPaced(deps, requestFor(work.marking, work.material, ordinal));
  if (!outcome.ok) {
    await failedTry(deps, work.marking, outcome.problem.kind, context);
    return null;
  }
  const overall = outcome.reply.overall.map((part) => part.band);
  const bands = [...criterionBands(work.marking.task, outcome.reply.answers, work.facts, overall)];
  await recordRun(deps.db, work.marking, runOf(outcome, { ordinal, startedAt, bands }));
  return bands;
}

/** A third marking is made when the first two disagree, or the Writing band was out of line. */
function needsThird(marking: Claimed, marked: Marked): boolean {
  const [first = [], second = []] = marked.map(bandValues);
  return marking.outOfLine || !markingsAgree(first, second);
}

/**
 * The markings of this answer: those made on an earlier try are kept; the first and second are
 * made, and a third when needed. Null when a try failed.
 */
async function markings(
  deps: MarkingDeps,
  work: Work,
  context: JobContext,
): Promise<Marked | null> {
  const made = await runsSoFar(deps.db, work.marking.id);
  const marked = made.map((run) =>
    criterionBands(work.marking.task, run.answers, work.facts, run.overall),
  );
  for (const ordinal of ORDINALS) {
    if (ordinal <= marked.length) continue;
    if (ordinal === 3 && !needsThird(work.marking, marked)) break;
    const bands = await oneMarking(deps, work, ordinal, context);
    if (bands === null) return null;
    marked.push(bands);
  }
  return marked;
}

const ORDINALS: readonly Ordinal[] = [1, 2, 3];

/** Gives the answer its bands; false when a try failed. */
async function giveBands(deps: MarkingDeps, work: Work, context: JobContext): Promise<boolean> {
  const floor = floorBand(work.facts.words);
  if (floor !== null) {
    await markMarking(deps.db, work.marking.id, floorGiven(work.marking, work.facts, floor));
    return true;
  }
  const marked = await markings(deps, work, context);
  if (marked === null) return false;
  await markMarking(deps.db, work.marking.id, markedGiven(work.facts, marked));
  return true;
}

/** Once every task is Marked: compare, send back for a third, or finish and tell the Student. */
async function settle(deps: MarkingDeps, work: Work, context: JobContext): Promise<void> {
  const { attemptId, studentId } = work.marking;
  const input = { attemptId, studentId, at: deps.now(), otherBands: deps.otherBands };
  const settled = await settleAttempt(deps.db, input);
  if (settled.kind === "again") {
    context.logger.info("marking out of line, a third marking each", {
      ...{ attemptId, markings: settled.markingIds.length },
    });
    await deps.markAgain(settled.markingIds, context.correlationId);
  }
  if (settled.kind === "done")
    await tellReady(deps, { ...work.marking, title: work.material.title }, context);
}

async function markClaimed(
  deps: MarkingDeps,
  marking: Claimed,
  context: JobContext,
): Promise<void> {
  const material = await materialOf(deps.db, marking);
  if (material === null) return failedTry(deps, marking, "no-answer", context);
  const facts = countFacts(material.answer, material.task.minWords);
  const work = { marking, material, facts };
  if (await giveBands(deps, work, context)) await settle(deps, work, context);
}

/** Runs one try of one Marking; nothing when it is done, failed or being tried elsewhere. */
export async function markWriting(
  deps: MarkingDeps,
  markingId: string,
  context: JobContext,
): Promise<void> {
  const marking = await claimMarking(deps.db, markingId, deps.now());
  if (marking === null) {
    context.logger.info("marking already handled", { markingId });
    return;
  }
  try {
    await markClaimed(deps, marking, context);
  } catch (error) {
    if (error instanceof MarkingNotYet) throw error;
    context.logger.warn("marking try broke", { ...fieldsOf(marking), ...errorFields(error) });
    await failedTry(deps, marking, "error", context);
  }
}
