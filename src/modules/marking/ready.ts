import type { Database } from "@/lib/db";
import type { JobContext } from "@/lib/entry";
import type { NotificationInput } from "@/lib/forms/notifications";
import { notify } from "@/modules/notifications";

import { allDone } from "./claim";

/**
 * When a Marking is ready (story 132): once every task of the Attempt is marked, the Student is
 * notified and emailed, once. The notification's once-key is the Attempt, so a try run twice
 * tells nobody twice; the email goes only with the notification first written.
 */

/** Queues the "Marking ready" email to the Student (the worker gives it Accounts and Mail). */
export type MailReady = (
  ready: { readonly studentId: string; readonly attemptId: string },
  correlationId: string,
) => Promise<void>;

type ReadyDeps = { readonly db: Database; readonly now: () => Date; readonly mailReady: MailReady };

type Ready = {
  readonly studentId: string;
  readonly attemptId: string;
  readonly title: string;
};

const TITLE_SHOWN = 80;

/** The Test's title as plain words for a notification: no markup or control characters. */
export function plainTitle(title: string): string {
  return title
    .replace(/[<>\p{Cc}]/gu, "")
    .trim()
    .slice(0, TITLE_SHOWN);
}

function readyNews(ready: Ready): NotificationInput {
  return {
    kind: "marking",
    title: "Your Writing Result is ready",
    text: `${plainTitle(ready.title)} is marked. See your estimated band for each Criterion and what Solvix counted in your answer.`,
    link: `/results/${ready.attemptId}`,
    onceKey: `marking:${ready.attemptId}`,
  };
}

export async function tellReady(deps: ReadyDeps, ready: Ready, context: JobContext): Promise<void> {
  const fields = { attemptId: ready.attemptId };
  if (!(await allDone(deps.db, ready.attemptId))) {
    context.logger.info("marking done, another task waits", fields);
    return;
  }
  const told = await notify(deps.db, ready.studentId, readyNews(ready), deps.now());
  if (!told.ok || !told.written) {
    context.logger.info("marking ready, already told", fields);
    return;
  }
  await deps.mailReady(ready, context.correlationId);
  context.logger.info("marking ready, student told", fields);
}
