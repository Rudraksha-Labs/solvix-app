import { requestHref, type RequestKind, type RequestState } from "@/lib/forms/premium";
import { priceWords } from "@/lib/forms/settings";
import { dateWords } from "@/lib/time";

/**
 * What the Tiers page and the Premium Request page say (ticket 37; stories 28 and 150 to 157;
 * prototype: Premium and Premium Request). Every Tier name, price and length comes from
 * Settings, passed in (DS-9). Pure.
 */

/** How long one payment lasts, from the default Premium Period: "a month", "for 3 months". */
export function periodWords(months: number): string {
  return months === 1 ? "a month" : `for ${String(months)} months`;
}

/** A price with its period, "Rs 1,500 a month"; while none is set, says so. */
export function amountWords(amount: number | null, per: string): string {
  return amount === null ? "Price not set yet" : `${priceWords(amount)} ${per}`;
}

/** The upgrade's extra, "Rs 1,000 extra". */
export function extraWords(amount: number | null): string {
  return amount === null ? "Price not set yet" : `${priceWords(amount)} extra`;
}

/** The upgrade's sum (story 152): "Rs 2,500 − Rs 1,500 = Rs 1,000". */
export function sumWords(sum: { readonly higher: number; readonly lower: number }): string {
  const extra = Math.max(0, sum.higher - sum.lower);
  return `${priceWords(sum.higher)} − ${priceWords(sum.lower)} = ${priceWords(extra)}`;
}

/** Days left of a Premium Period or Trial: "ends today", "1 day left", "29 days left". */
export function daysLeftWords(daysLeft: number): string {
  if (daysLeft <= 0) return "ends today";
  return daysLeft === 1 ? "1 day left" : `${String(daysLeft)} days left`;
}

export function keepsEndWords(end: Date): string {
  return `Your Premium Period keeps its end date, ${dateWords(end)}.`;
}

export type CurrentWords = {
  readonly name: string;
  readonly trial: boolean;
  readonly cover: { readonly daysLeft: number; readonly endsAt: Date } | null;
};

/** The line under "Tiers" (prototype: Premium's lead). */
export function leadWords(current: CurrentWords, per: string): string {
  const { cover } = current;
  if (cover === null)
    return `Compare what each Tier includes. Pay once ${per}; there is no automatic renewal.`;
  const left = `${daysLeftWords(cover.daysLeft)}, until ${dateWords(cover.endsAt)}`;
  return current.trial
    ? `You are trying ${current.name}: ${left}. Send a Premium Request to keep it after the trial.`
    : `You are on ${current.name}: ${left}.`;
}

/** The one line on the Tiers page while a request waits (story 150). */
export function waitingWords(kind: RequestKind, tierName: string): string {
  return kind === "upgrade"
    ? `Your upgrade to ${tierName} is waiting for approval.`
    : `Your request for ${tierName} is waiting for approval.`;
}

/** A request's state in words (DS-4: never colour alone). */
export const STATE_WORDS: Readonly<Record<RequestState, string>> = {
  waiting: "Waiting for approval",
  approved: "Approved",
  rejected: "Not approved",
  cancelled: "Cancelled",
};

export const KIND_WORDS: Readonly<Record<RequestKind, string>> = {
  new: "New request",
  renewal: "Renewal",
  upgrade: "Upgrade",
};

/** The button on a Tier's card for an offer (stories 151, 152 and 154). */
export function offerButton(
  kind: RequestKind,
  rank: 1 | 2,
  name: string,
): { readonly label: string; readonly href: string } {
  if (kind === "upgrade") return { label: `Upgrade to ${name}`, href: requestHref("upgrade") };
  const choice = rank === 1 ? "1" : "2";
  const label = kind === "renewal" ? `Renew ${name}` : `Request ${name}`;
  return { label, href: requestHref(choice) };
}
