import { dateWords } from "@/lib/time";

/**
 * What the Consultancy links page says (ticket 15; stories 199 to 202; prototype: Admin,
 * Consultancy links). The Trial's Tier and days are Settings (ADR 0003), passed in. Pure, for the
 * page and the tests.
 */

export type Said = { readonly text: string; readonly failed: boolean };

/** What approving this Student's link gives: a Trial, or why none. */
export type ApprovalOffer =
  | {
      readonly kind: "trial";
      readonly tierName: string;
      readonly tierRank: 1 | 2;
      readonly days: number;
      readonly endsAt: Date;
    }
  | { readonly kind: "paying"; readonly tierName: string }
  | { readonly kind: "had" };

export type WaitingRow = {
  readonly linkId: string;
  readonly name: string;
  readonly email: string;
  readonly joinedAt: Date | null;
  readonly consultancy: string;
  readonly codeActive: boolean;
  readonly partnerCode: string;
  readonly askedAt: Date;
  readonly offer: ApprovalOffer;
};

export type DecidedRow = {
  readonly linkId: string;
  readonly name: string;
  readonly consultancy: string;
  readonly state: "approved" | "rejected";
  readonly decidedBy: string;
  readonly decidedAt: Date | null;
  readonly reason: string | null;
  readonly trial: { readonly tierName: string; readonly days: number } | null;
};

export type TrialTermsShown = {
  readonly tierName: string;
  readonly tierRank: 1 | 2;
  readonly days: number;
};

function trialWords(days: number, tierName: string): string {
  return `${String(days)}-day ${tierName} Trial`;
}

export function headLine(waiting: number, terms: TrialTermsShown): string {
  const count =
    waiting === 0
      ? "No links are waiting."
      : `${String(waiting)} link${waiting === 1 ? "" : "s"} waiting, oldest first.`;
  return `${count} Approving starts a ${trialWords(terms.days, terms.tierName)}.`;
}

export function approveLead(offer: ApprovalOffer): string {
  if (offer.kind === "trial")
    return `Links the Student and starts a ${trialWords(offer.days, offer.tierName)}.`;
  if (offer.kind === "paying")
    return `Links the Student. No Trial starts: they are already paying for ${offer.tierName}.`;
  return "Links the Student. No Trial starts: a Student gets the Trial once, and they have had theirs.";
}

export function approveButton(offer: ApprovalOffer): string {
  return offer.kind === "trial" ? "Approve and start the Trial" : "Approve the link";
}

/** What the approve action answered, as the page receives it. */
export type ApproveAnswer =
  | {
      readonly ok: true;
      readonly consultancy: string;
      readonly trial: {
        readonly tierName: string;
        readonly days: number;
        readonly endsAt: Date;
      } | null;
      readonly noTrial: string | null;
    }
  | { readonly ok: false; readonly reason: string }
  | { readonly problem: "not-found" };

const REFUSALS: Readonly<Record<string, string>> = {
  decided: "Another Admin has decided this link already. The list is up to date now.",
  "not-found": "That link is no longer here. The list is up to date now.",
  invalid: "Write a reason. The Student reads it.",
};

export function refusalWords(reason: string): Said {
  return { text: REFUSALS[reason] ?? REFUSALS["not-found"] ?? "", failed: true };
}

export function approvedSaid(name: string, answer: ApproveAnswer): Said {
  if ("problem" in answer) return refusalWords("not-found");
  if (!answer.ok) return refusalWords(answer.reason);
  const trial =
    answer.trial === null
      ? ""
      : ` and has ${answer.trial.tierName} on Trial until ${dateWords(answer.trial.endsAt)}`;
  return {
    text: `Approved. ${name} is linked to ${answer.consultancy}${trial}. They are told.`,
    failed: false,
  };
}

export function rejectedSaid(name: string): Said {
  return { text: `Rejected. ${name} is told why and is not linked.`, failed: false };
}

export function outcomeWords(row: DecidedRow): string {
  if (row.state === "rejected")
    return `Not linked. Reason given to the Student: ${row.reason ?? ""}`;
  return row.trial === null
    ? "Linked, without a Trial."
    : `Linked. A ${trialWords(row.trial.days, row.trial.tierName)} started.`;
}
