import type { RequestKind, RequestState } from "@/lib/forms/premium";
import { priceWords } from "@/lib/forms/settings";
import { dateWords } from "@/lib/time";

/**
 * What the Premium Requests page says (ticket 38; stories 203 to 207; prototype: Admin, Premium
 * Requests). The Tiers' names are Settings (ADR 0003), passed in. Pure, for the page and tests.
 */

export type Said = { readonly text: string; readonly failed: boolean };

export function headLine(waiting: number): string {
  if (waiting === 0) return "No requests are waiting.";
  return `${String(waiting)} request${waiting === 1 ? "" : "s"} waiting, oldest first.`;
}

export const KIND_WORDS: Readonly<Record<RequestKind, string>> = {
  new: "New request",
  renewal: "Renewal",
  upgrade: "Upgrade",
};

/** "Asks for Max", "Asks to renew Plus", "Asks to upgrade to Max". */
export function askWords(kind: RequestKind, tierName: string): string {
  if (kind === "upgrade") return `asks to upgrade to ${tierName}`;
  if (kind === "renewal") return `asks to renew ${tierName}`;
  return `asks for ${tierName}`;
}

export function amountWords(amount: number | null): string {
  return amount === null ? "No price was set" : priceWords(amount);
}

const STATE_WORDS: Readonly<Record<RequestState, string>> = {
  waiting: "waiting",
  approved: "approved",
  rejected: "not approved",
  cancelled: "cancelled by the Student",
};

/** One earlier request in a line: "Plus, renewal, approved, sent 2 Nov 2026". */
export function earlierWords(earlier: {
  readonly tierName: string;
  readonly kind: RequestKind;
  readonly state: RequestState;
  readonly sentAt: Date;
}): string {
  const kind = earlier.kind === "new" ? "" : `, ${KIND_WORDS[earlier.kind].toLowerCase()}`;
  return `${earlier.tierName}${kind}, ${STATE_WORDS[earlier.state]}, sent ${dateWords(earlier.sentAt)}`;
}

/** The Premium Period an approval would give, in words: "Today, 5 Dec 2026, to 5 Jan 2027". */
export function periodWords(startsAt: Date, endsAt: Date, now: Date): string {
  const start = dateWords(startsAt);
  const from = start === dateWords(now) ? `Today, ${start}` : `From ${start}`;
  return `${from}, to ${dateWords(endsAt)}`;
}

export function approveButton(tierName: string, endsAt: Date, upgrade: boolean): string {
  const what = upgrade ? "Approve the upgrade" : "Approve";
  return `${what}: ${tierName} until ${dateWords(endsAt)}`;
}

/** What the approve action answered, as the page receives it. */
export type ApproveAnswer =
  | {
      readonly ok: true;
      readonly kind: RequestKind;
      readonly tierName: string;
      readonly endsAt: Date;
    }
  | { readonly ok: false; readonly reason: string }
  | { readonly problem: "not-found" };

/** What the reject action answered, as the page receives it. */
export type RejectAnswer =
  | { readonly ok: true; readonly tierName: string }
  | { readonly ok: false; readonly reason: string }
  | { readonly problem: "not-found" };

const REFUSALS: Readonly<Record<string, string>> = {
  decided: "Another Admin has decided this request already. The list is up to date now.",
  "not-found": "That request is no longer here. The list is up to date now.",
  changed:
    "The Student is no longer on the lower paid Tier, so this upgrade cannot be approved. Reject it with a reason.",
  invalid: "Check the Tier and the length, then try again.",
};

export function refusalWords(reason: string): Said {
  return { text: REFUSALS[reason] ?? REFUSALS["not-found"] ?? "", failed: true };
}

export function approvedSaid(name: string, answer: ApproveAnswer): Said {
  if ("problem" in answer) return refusalWords("not-found");
  if (!answer.ok) return refusalWords(answer.reason);
  const what = answer.kind === "upgrade" ? "Upgrade approved." : "Approved.";
  return {
    text: `${what} ${name} has ${answer.tierName} until ${dateWords(answer.endsAt)}. They are told by email.`,
    failed: false,
  };
}

export function rejectedSaid(name: string, answer: RejectAnswer): Said {
  if ("problem" in answer) return refusalWords("not-found");
  if (!answer.ok)
    return answer.reason === "invalid"
      ? { text: "Write a reason. The Student reads it.", failed: true }
      : refusalWords(answer.reason);
  return { text: `Rejected. ${name} is told why by email.`, failed: false };
}

/** The decided list's last column: the reason, or the Premium Period given. */
export function outcomeWords(row: {
  readonly state: "approved" | "rejected";
  readonly kind: RequestKind;
  readonly reason: string | null;
  readonly period: { readonly startsAt: Date; readonly endsAt: Date } | null;
}): string {
  if (row.state === "rejected") return row.reason ?? "";
  if (row.period === null) return "";
  const until = dateWords(row.period.endsAt);
  if (row.kind === "upgrade") return `Until ${until} (upgrade, the same end date)`;
  if (row.kind === "renewal") return `From ${dateWords(row.period.startsAt)}, until ${until}`;
  return `Until ${until}`;
}
