import { z } from "zod";

import { recordAdminAction } from "@/lib/admin-actions";
import type { Transaction } from "@/lib/db";
import { DECISION_REASON_MAX } from "@/lib/forms/premium";
import { monthsWords } from "@/lib/forms/settings";
import { addNepalMonths, dateWords, onNepalDate } from "@/lib/time";
import { notify } from "@/modules/notifications";

import type { PremiumAdminDeps } from "./decide";
import {
  endPeriodsNow,
  endTrialNow,
  idSchema,
  liveChain,
  monthsSchema,
  moveEnd,
  rankSchema,
  writePeriod,
} from "./periods";
import { coveringOf, type LivePeriod } from "./plan";

/**
 * An Admin changing a Student's Premium directly (ticket 38; stories 185 and 186): turning it on
 * without a request (a payment made in person), with a note kept on the Premium Period; ending it
 * today; or moving its end date; each with a reason, in one transaction with its Admin action
 * line (on the Student, so it shows in their history) and the Student's notification. The Student
 * is checked to exist by the caller (Accounts).
 */

type Refused<R extends string> = { readonly ok: false; readonly reason: R };

type Change = { readonly studentId: string; readonly adminId: string; readonly at: Date };

export type TurnPremiumOnInput = Change & {
  /** A paid Tier by rank (1 or 2), checked here. */
  readonly tierRank: number;
  readonly months: number;
  readonly note: string;
};

export type TurnPremiumOnResult =
  | { readonly ok: true; readonly tierName: string; readonly endsAt: Date }
  | Refused<"invalid" | "paying">;

export type EndPremiumResult =
  { readonly ok: true; readonly freeTier: string } | Refused<"invalid" | "none">;

export type ChangeEndResult =
  { readonly ok: true; readonly endsAt: Date } | Refused<"invalid" | "none" | "past">;

const INVALID = { ok: false, reason: "invalid" } as const;
const NONE = { ok: false, reason: "none" } as const;
const PREMIUM_PAGE = "/tiers";

const words = z.string().trim().min(1).max(DECISION_REASON_MAX);
const changeSchema = { studentId: idSchema, adminId: idSchema, at: z.date() };
const turnOnSchema = z.strictObject({
  ...changeSchema,
  tierRank: rankSchema,
  months: monthsSchema,
  note: words,
});
const endSchema = z.strictObject({ ...changeSchema, reason: words });
const moveSchema = z.strictObject({ ...changeSchema, endsOn: z.iso.date(), reason: words });

type Line = {
  readonly what: string;
  readonly reason: string;
  readonly title: string;
  readonly text: string;
};

/** The Admin action line on the Student and the notification telling them. */
async function recordChange(tx: Transaction, change: Change, line: Line): Promise<void> {
  await recordAdminAction(tx, {
    adminId: change.adminId,
    subject: "student",
    subjectId: change.studentId,
    what: line.what,
    reason: line.reason,
    at: change.at,
  });
  await notify(
    tx,
    change.studentId,
    { kind: "premium-ending", title: line.title, text: line.text, link: PREMIUM_PAGE },
    change.at,
  );
}

/** Turn Premium on now for a Student who is not paying (story 185); a running Trial ends. */
export async function turnPremiumOn(
  deps: PremiumAdminDeps,
  input: TurnPremiumOnInput,
): Promise<TurnPremiumOnResult> {
  const checked = turnOnSchema.safeParse(input);
  if (!checked.success) return INVALID;
  const turn = checked.data;
  const tierName = (await deps.tierNames())[turn.tierRank];
  const endsAt = addNepalMonths(turn.at, turn.months);
  return deps.db.transaction(async (tx) => {
    const chain = await liveChain(tx, turn.studentId, turn.at);
    if (coveringOf(chain, turn.at) !== undefined) return { ok: false, reason: "paying" } as const;
    const period = { tierRank: turn.tierRank, startsAt: turn.at, endsAt, note: turn.note };
    await writePeriod(tx, { ...period, studentId: turn.studentId, createdBy: turn.adminId });
    await endTrialNow(tx, turn.studentId, { at: turn.at, reason: "An Admin turned Premium on" });
    await recordChange(tx, turn, {
      what: `Turned Premium on: ${tierName} for ${monthsWords(turn.months)}`,
      reason: turn.note,
      title: `You are on ${tierName}`,
      text: `An Admin turned ${tierName} on for you, until ${dateWords(endsAt)}.`,
    });
    return { ok: true, tierName, endsAt } as const;
  });
}

/** End a Student's Premium today (story 186): every period that covers now or later ends now. */
export async function endPremiumEarly(
  deps: PremiumAdminDeps,
  input: Change & { readonly reason: string },
): Promise<EndPremiumResult> {
  const checked = endSchema.safeParse(input);
  if (!checked.success) return INVALID;
  const end = checked.data;
  const names = await deps.tierNames();
  return deps.db.transaction(async (tx) => {
    const chain = await liveChain(tx, end.studentId, end.at);
    const covering = coveringOf(chain, end.at);
    if (covering === undefined) return NONE;
    const ids = chain.map((period) => period.id);
    await endPeriodsNow(tx, ids, { at: end.at, reason: end.reason });
    await recordChange(tx, end, {
      what: `Ended the Premium Period early (${names[covering.rank]})`,
      reason: end.reason,
      title: "Your Premium Period has ended",
      text: `An Admin ended your Premium Period today. You are on ${names[0]} now; your Results are kept.`,
    });
    return { ok: true, freeTier: names[0] } as const;
  });
}

/** The period whose end is the Student's Premium's end: the last of the live ones. */
function lastOf(chain: readonly LivePeriod[]): LivePeriod | undefined {
  return chain.toSorted((a, b) => a.endsAt.getTime() - b.endsAt.getTime()).at(-1);
}

/** Move the end of a Student's Premium to another day (story 186), never into the past. */
export async function changePremiumEnd(
  deps: PremiumAdminDeps,
  input: Change & { readonly endsOn: string; readonly reason: string },
): Promise<ChangeEndResult> {
  const checked = moveSchema.safeParse(input);
  if (!checked.success) return INVALID;
  const move = checked.data;
  return deps.db.transaction(async (tx) => {
    const chain = await liveChain(tx, move.studentId, move.at);
    const last = lastOf(chain);
    if (coveringOf(chain, move.at) === undefined || last === undefined) return NONE;
    const endsAt = onNepalDate(move.endsOn, last.endsAt);
    if (endsAt <= move.at || endsAt <= last.startsAt) return { ok: false, reason: "past" } as const;
    await moveEnd(tx, last.id, endsAt);
    await recordChange(tx, move, {
      what: `Changed the end of the Premium Period from ${dateWords(last.endsAt)} to ${dateWords(endsAt)}`,
      reason: move.reason,
      title: "Your Premium Period has a new end date",
      text: `An Admin changed the end of your Premium Period. It ends on ${dateWords(endsAt)}.`,
    });
    return { ok: true, endsAt } as const;
  });
}
