import type { JobContext } from "@/lib/entry";

import { failMarking, releaseMarking, type Claimed } from "./claim";
import type { MarkingDeps } from "./run";

/**
 * A Marking's try that did not give a band (ticket 31; ADR 0008): let go to be tried again, or
 * Failed after the last try; a busy provider never uses a try (owner, 10 December 2026).
 */

/** The first try and four retries, after an error (owner, 10 December 2026). */
export const MARKING_MAX_TRIES = 5;

/**
 * How long a Marking waits when the provider is busy (too many calls or tokens a minute or a day)
 * before it is queued again (owner, 10 December 2026): a minute, then twice the wait before, at
 * most 15 minutes, as often as it takes. Such a wait never uses a try. A minute's limit is over
 * after the first wait; a day's is waited out without asking every minute all night.
 */
export const BUSY_FIRST_WAIT_SECONDS = 60;
export const BUSY_LONGEST_WAIT_SECONDS = 900;

/** The wait after this many busy waits already. */
export function busyWaitSeconds(waitedBefore: number): number {
  return Math.min(BUSY_FIRST_WAIT_SECONDS * 2 ** waitedBefore, BUSY_LONGEST_WAIT_SECONDS);
}

/** A claimed Marking, with how many times it has already waited for a busy provider. */
export type ClaimedTry = Claimed & { readonly busyWaits: number };

/** Thrown so the queue tries again later; it says nothing about the answer or the provider. */
export class MarkingNotYet extends Error {
  constructor() {
    super("The Marking could not be made; it will be tried again.");
    this.name = "MarkingNotYet";
  }
}

type Fields = Readonly<Record<string, string | number>>;

export const fieldsOf = (marking: Claimed): Fields => ({
  ...{ markingId: marking.id, attemptId: marking.attemptId },
  ...{ place: marking.place, tries: marking.tries },
});

/**
 * The provider was busy: the try is given back and the Marking queued again for later, as many
 * times as it takes, so it is never Failed for it (owner, 10 December 2026).
 */
export async function busyWait(
  deps: MarkingDeps,
  marking: ClaimedTry,
  context: JobContext,
): Promise<void> {
  if (deps.markLater === undefined) return failedTry(deps, marking, "busy", context);
  const waitSeconds = busyWaitSeconds(marking.busyWaits);
  await releaseMarking(deps.db, marking.id, "busy", { giveBackTry: true });
  const job = { markingId: marking.id, busyWaits: marking.busyWaits + 1 };
  await deps.markLater(job, waitSeconds, context.correlationId);
  context.logger.info("provider busy, marking waits", {
    ...fieldsOf(marking),
    ...{ waitSeconds, busyWaits: job.busyWaits },
  });
}

/** A try that failed: let go to be tried again (thrown), or Failed after the last try. */
export async function failedTry(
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
