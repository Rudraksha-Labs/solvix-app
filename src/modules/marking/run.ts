import type { Database } from "@/lib/db";
import type { JobContext } from "@/lib/entry";
import { errorFields } from "@/lib/logger";
import type { WritingTask } from "@/lib/test-format";
import { WRITING_CRITERIA } from "@/lib/writing";
import { finishedAttempt } from "@/modules/attempts";
import { readSetting } from "@/modules/settings";

import { checklistFor, criterionBands, floorBand, taskBand, type FloorBand } from "./bands";
import {
  claimMarking,
  failMarking,
  finishMarking,
  releaseMarking,
  type Claimed,
  type Given,
  type Run,
} from "./claim";
import { countFacts, type CountedFacts } from "./facts";
import { takeSlot } from "./pace";
import type { ChecklistReply, ChecklistRequest } from "./provider/checklist";
import { askChecklist, type MarkingOutcome, type ProviderDeps } from "./provider/port";
import { tellReady, type MailReady } from "./ready";
import { CHECKLIST_VERSION } from "./steady";

/**
 * Marking one task (ticket 31; spec, Writing Marking; ADR 0006 and 0008): code counts the facts;
 * an answer at the floor is given its band by rule without the AI Provider; otherwise the
 * provider in Settings answers the checklist, paced to the calls-a-minute Setting, and code turns
 * the answers and the facts into bands. A failed try is tried again with growing waits, six tries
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

function requestFor(marking: Claimed, material: Material): ChecklistRequest {
  return {
    task: material.task.text,
    answer: material.answer,
    questions: checklistFor(marking.task).map(({ id, text }) => ({ id, text })),
    commentOn: marking.depth === "detailed" ? [...WRITING_CRITERIA[marking.task]] : [],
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
  return { facts, bands, taskBand: floor.band, floor: floor.reason, comments: null };
}

function markedGiven(marking: Claimed, facts: CountedFacts, reply: ChecklistReply): Given {
  const bands = criterionBands(marking.task, reply.answers, facts);
  const comments = marking.depth === "detailed" ? reply.comments : null;
  const band = taskBand(bands.map((item) => item.band));
  return { facts, bands, taskBand: band, floor: null, comments };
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

async function markAtFloor(
  deps: MarkingDeps,
  marking: Claimed,
  found: { readonly facts: CountedFacts; readonly floor: FloorBand },
): Promise<void> {
  const given = floorGiven(marking, found.facts, found.floor);
  await finishMarking(deps.db, marking, { ...given, run: null, at: deps.now() });
}

/** The provider's marking as it is recorded: who marked it, its answers and its timings. */
function runOf(outcome: Extract<MarkingOutcome, { ok: true }>, startedAt: Date): Run {
  return {
    ...{ provider: outcome.provider, model: outcome.model, checklistVersion: CHECKLIST_VERSION },
    ...{ answers: outcome.reply.answers, startedAt, milliseconds: outcome.milliseconds },
  };
}

/** Asks the provider; true when the Marking is done, false when the try failed (and was let go). */
async function markByProvider(
  deps: MarkingDeps,
  work: { readonly marking: Claimed; readonly material: Material; readonly facts: CountedFacts },
  context: JobContext,
): Promise<boolean> {
  const startedAt = deps.now();
  const outcome = await askPaced(deps, requestFor(work.marking, work.material));
  if (!outcome.ok) {
    await failedTry(deps, work.marking, outcome.problem.kind, context);
    return false;
  }
  await finishMarking(deps.db, work.marking, {
    ...markedGiven(work.marking, work.facts, outcome.reply),
    ...{ run: runOf(outcome, startedAt), at: deps.now() },
  });
  return true;
}

async function markClaimed(
  deps: MarkingDeps,
  marking: Claimed,
  context: JobContext,
): Promise<void> {
  const material = await materialOf(deps.db, marking);
  if (material === null) return failedTry(deps, marking, "no-answer", context);
  const facts = countFacts(material.answer, material.task.minWords);
  const floor = floorBand(facts.words);
  if (floor !== null) await markAtFloor(deps, marking, { facts, floor });
  else if (!(await markByProvider(deps, { marking, material, facts }, context))) return;
  await tellReady(deps, { ...marking, title: material.title }, context);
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
