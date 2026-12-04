import { and, eq, isNotNull, isNull, or } from "drizzle-orm";

import { recordAdminAction } from "@/lib/admin-actions";
import type { Database, Executor } from "@/lib/db";
import { bandText } from "@/lib/forms/band-tables";
import { finishedAttempt } from "@/modules/attempts";
import { notify } from "@/modules/notifications";

import { plainTitle } from "./ready";
import { markingBandChanges, markings } from "./tables";

/**
 * What an Admin does on the AI Marking page (ticket 32; stories 134, 249, 250 and 252): run a
 * failed Marking again; keep a flagged band; or change it with a reason, recorded with who and
 * when, shown on the Student's Result and told to the Student. Changing a flagged band is the
 * only way a Result's band ever changes (decision 112). Each is written with its Admin action
 * line in one transaction, and is safe to send twice.
 */

export type Refused = {
  readonly ok: false;
  readonly reason: "not-found" | "not-failed" | "not-flagged" | "already-read" | "same-band";
};

type Act = { readonly markingId: string; readonly adminId: string; readonly at: Date };

/** The Admin action line for an act on a Marking. */
const lineOf = (act: Act) =>
  ({ adminId: act.adminId, at: act.at, subject: "marking", subjectId: act.markingId }) as const;

async function refusal(db: Executor, markingId: string, when: Refused["reason"]): Promise<Refused> {
  const [row] = await db.select().from(markings).where(eq(markings.id, markingId));
  if (row === undefined) return { ok: false, reason: "not-found" };
  if (when !== "not-failed" && row.readState !== null) return { ok: false, reason: "already-read" };
  return { ok: false, reason: when };
}

/**
 * Run a failed Marking again (story 249): it waits again with its tries counted from nothing, and
 * the markings already made are kept. The caller queues its job. The Student sees "being
 * prepared" until it is done.
 */
export async function runAgain(db: Database, act: Act): Promise<{ readonly ok: true } | Refused> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(markings)
      .set({ state: "waiting", tries: 0, lastProblem: null, finishedAt: null, claimedUntil: null })
      .where(and(eq(markings.id, act.markingId), eq(markings.state, "failed")))
      .returning({ id: markings.id });
    if (rows.length === 0) return refusal(tx, act.markingId, "not-failed");
    await recordAdminAction(tx, { ...lineOf(act), what: "Ran a failed Marking again" });
    return { ok: true } as const;
  });
}

const FLAGGED_UNREAD = (markingId: string) =>
  and(
    eq(markings.id, markingId),
    eq(markings.state, "done"),
    or(eq(markings.disagreed, true), isNotNull(markings.outOfLine)),
    isNull(markings.readState),
  );

/** Keep a flagged Marking's band (story 250): nothing changes for the Student. */
export async function keepBand(db: Database, act: Act): Promise<{ readonly ok: true } | Refused> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(markings)
      .set({ readState: "kept", readBy: act.adminId, readAt: act.at })
      .where(FLAGGED_UNREAD(act.markingId))
      .returning({ id: markings.id });
    if (rows.length === 0) return refusal(tx, act.markingId, "not-flagged");
    await recordAdminAction(tx, { ...lineOf(act), what: "Kept the band of a flagged Marking" });
    return { ok: true } as const;
  });
}

export type BandChangeInput = Act & { readonly band: number; readonly reason: string };

type Changed = {
  readonly attemptId: string;
  readonly studentId: string;
  readonly place: number;
  readonly from: number;
};

/** Tells the Student their band was changed, with the reason (story 134). */
async function tellChanged(tx: Executor, changed: Changed, input: BandChangeInput): Promise<void> {
  const done = await finishedAttempt(tx, changed);
  const title = done?.state === "submitted" ? plainTitle(done.test.title).slice(0, 60) : "Writing";
  await notify(
    tx,
    changed.studentId,
    {
      kind: "band",
      title: "Your Writing band was changed",
      text: `Task ${String(changed.place)} of ${title}: from ${bandText(changed.from)} to ${bandText(input.band)}. ${input.reason}`,
      link: `/results/${changed.attemptId}`,
    },
    input.at,
  );
}

async function recordChange(tx: Executor, changed: Changed, input: BandChangeInput): Promise<void> {
  const { markingId, adminId, at, band, reason } = input;
  await tx
    .insert(markingBandChanges)
    .values({ markingId, oldBand: changed.from, newBand: band, reason, adminId, at });
  await recordAdminAction(tx, {
    ...lineOf(input),
    what: `Changed a Writing task band from ${bandText(changed.from)} to ${bandText(band)}`,
    reason,
  });
  await tellChanged(tx, changed, input);
}

/**
 * Change a flagged Marking's task band with a reason (stories 134, 250 and 252): the old and new
 * band, the reason, the Admin and the time are recorded; the Student's Result shows the new band
 * at once and the Student is notified with the reason. Only once for each Marking.
 */
export async function changeBand(
  db: Database,
  input: BandChangeInput,
): Promise<{ readonly ok: true; readonly from: number; readonly to: number } | Refused> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(markings)
      .where(FLAGGED_UNREAD(input.markingId))
      .for("update");
    if (row === undefined) return refusal(tx, input.markingId, "not-flagged");
    const from = row.taskBand ?? 0;
    if (from === input.band) return { ok: false, reason: "same-band" } as const;
    await tx
      .update(markings)
      .set({ readState: "changed", readBy: input.adminId, readAt: input.at })
      .where(eq(markings.id, row.id));
    await recordChange(tx, { ...row, from }, input);
    return { ok: true, from, to: input.band } as const;
  });
}
