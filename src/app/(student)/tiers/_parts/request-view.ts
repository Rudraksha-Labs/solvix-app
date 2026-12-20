import type { RequestKind, RequestPageQuery, RequestState } from "@/lib/forms/premium";
import type { PaymentShown } from "@/lib/forms/payment-methods";
import { fillPriceLine } from "@/lib/forms/price-line";
import { priceWords } from "@/lib/forms/settings";
import { dateWords, whenWords } from "@/lib/time";
import type { TierOffer, TiersPage } from "@/modules/entitlements";
import type { StudentRequest } from "@/modules/premium";

import {
  amountWords,
  daysLeftWords,
  extraWords,
  KIND_WORDS,
  keepsEndWords,
  STATE_WORDS,
  sumWords,
} from "./words";

/**
 * What the Premium Request page shows (ticket 37; stories 155 to 157; prototype: Premium Request
 * in each state, and the upgrade), decided on the server from the Tiers page's offers, the
 * Student's own requests and the address: the waiting request with a way to cancel it; else the
 * form (the upgrade when asked for and offered, a Student not on the lower paid Tier getting the
 * ordinary form; otherwise a choice of the Tiers offered); or, with nothing to ask for, a line
 * saying so. Earlier requests are listed with their outcome. Pure.
 */

export type PaidChoice = "1" | "2";

export type TierChoice = {
  readonly choice: PaidChoice;
  readonly rank: 1 | 2;
  readonly name: string;
  readonly price: string;
  readonly kind: "new" | "renewal";
};

export type UpgradeShown = {
  readonly name: string;
  readonly fromName: string;
  /** The extra alone ("Rs 1,000"), and with its word ("Rs 1,000 extra"). */
  readonly price: string;
  readonly extra: string;
  readonly sum: string | null;
  readonly keepsEnd: string;
};

export type EarlierRow = {
  readonly id: string;
  readonly tierName: string;
  readonly rank: 1 | 2;
  readonly kind: string;
  readonly state: RequestState;
  readonly stateWords: string;
  readonly sent: string;
  readonly amount: string;
  readonly reason: string | null;
};

export type WaitingShown = {
  readonly id: string;
  readonly kind: RequestKind;
  readonly rank: 1 | 2;
  readonly tierName: string;
  readonly fromName: string;
  readonly amount: string;
  readonly sent: string;
  readonly keepsEnd: string | null;
};

export type RequestView =
  | {
      readonly state: "waiting";
      readonly request: WaitingShown;
      readonly earlier: readonly EarlierRow[];
    }
  | {
      readonly state: "form";
      readonly upgrade: UpgradeShown | null;
      readonly choices: readonly TierChoice[];
      readonly chosen: PaidChoice | null;
      readonly instructions: string;
      readonly payLine: string;
      /** The Payment Methods, in the Admin's order (Payment Methods work, ticket 03). */
      readonly methods: readonly PaymentShown[];
      readonly rejected: string | null;
      readonly earlier: readonly EarlierRow[];
    }
  | { readonly state: "nothing"; readonly line: string; readonly earlier: readonly EarlierRow[] };

export type RequestInputs = {
  readonly page: TiersPage;
  readonly requests: readonly StudentRequest[];
  readonly query: RequestPageQuery;
  /** How long one payment lasts, in words ("a month"). */
  readonly per: string;
  readonly instructions: string;
  /** The Admin's price line, with `{prices}` where the Tiers' names and prices go. */
  readonly priceLine: string;
  readonly methods: readonly PaymentShown[];
  readonly now: Date;
};

const nameOf = (page: TiersPage, rank: number): string => page.tiers[rank]?.name ?? "";

function amountOf(request: StudentRequest, per: string): string {
  return request.kind === "upgrade" ? extraWords(request.amount) : amountWords(request.amount, per);
}

function earlierRow(request: StudentRequest, inputs: RequestInputs): EarlierRow {
  return {
    id: request.id,
    tierName: nameOf(inputs.page, request.tierRank),
    rank: request.tierRank,
    kind: KIND_WORDS[request.kind],
    state: request.state,
    stateWords: STATE_WORDS[request.state],
    sent: whenWords(request.sentAt, inputs.now),
    amount: amountOf(request, inputs.per),
    reason: request.state === "rejected" ? request.reason : null,
  };
}

function waitingOf(request: StudentRequest, inputs: RequestInputs): WaitingShown {
  const end = inputs.page.current.cover?.endsAt ?? null;
  return {
    id: request.id,
    kind: request.kind,
    rank: request.tierRank,
    tierName: nameOf(inputs.page, request.tierRank),
    fromName: nameOf(inputs.page, inputs.page.current.rank),
    amount: amountOf(request, inputs.per),
    sent: whenWords(request.sentAt, inputs.now),
    keepsEnd: request.kind === "upgrade" && end !== null ? dateWords(end) : null,
  };
}

type Upgrade = Extract<TierOffer, { kind: "upgrade" }>;

function upgradeShown(offer: Upgrade, page: TiersPage): UpgradeShown {
  return {
    name: nameOf(page, offer.rank),
    fromName: nameOf(page, page.current.rank),
    price: offer.amount === null ? "Price not set yet" : priceWords(offer.amount),
    extra: extraWords(offer.amount),
    sum: offer.sum === null ? null : sumWords(offer.sum),
    keepsEnd: keepsEndWords(offer.keepsEnd),
  };
}

function choiceOf(offer: Exclude<TierOffer, Upgrade>, inputs: RequestInputs): TierChoice {
  return {
    choice: offer.rank === 1 ? "1" : "2",
    rank: offer.rank,
    name: nameOf(inputs.page, offer.rank),
    price: amountWords(offer.amount, inputs.per),
    kind: offer.kind,
  };
}

function choicesOf(inputs: RequestInputs): TierChoice[] {
  return inputs.page.offers.flatMap((offer) =>
    offer.kind === "upgrade" ? [] : [choiceOf(offer, inputs)],
  );
}

/**
 * The line under how to pay: for the upgrade, the difference (not editable); otherwise the
 * Admin's price line with the Tiers offered, by name and price from Tiers (decision 240), or
 * nothing when the Admin left it empty.
 */
function payLineOf(
  upgrade: UpgradeShown | null,
  choices: readonly TierChoice[],
  priceLine: string,
): string {
  if (upgrade !== null)
    return `Pay only the difference: ${upgrade.extra}${upgrade.sum === null ? "" : ` (${upgrade.sum})`}.`;
  const prices = choices.map((choice) => `${choice.name} ${choice.price}`).join(", ");
  return fillPriceLine(priceLine, prices);
}

function nothingLine(page: TiersPage): string {
  const name = nameOf(page, page.current.rank);
  const { cover } = page.current;
  if (cover === null) return `There is nothing to ask for on ${name} now.`;
  return `You are on ${name}: ${daysLeftWords(cover.daysLeft)}, until ${dateWords(cover.endsAt)}. Renew shows on the Tiers page in the last seven days.`;
}

/** The upgrade, when it is asked for (or is all there is) and offered. */
function upgradeOf(inputs: RequestInputs, choices: readonly TierChoice[]): UpgradeShown | null {
  const offer = inputs.page.offers.find((item): item is Upgrade => item.kind === "upgrade");
  const wanted = inputs.query.kind === "upgrade" || choices.length === 0;
  return wanted && offer !== undefined ? upgradeShown(offer, inputs.page) : null;
}

/** The Tier chosen first: the one the address named when offered, else the first. */
function chosenOf(inputs: RequestInputs, choices: readonly TierChoice[]): PaidChoice | null {
  const asked = choices.find((item) => item.choice === inputs.query.tier);
  return (asked ?? choices[0])?.choice ?? null;
}

/** The reason the latest request was not approved, when it was refused. */
function rejectedOf(requests: readonly StudentRequest[]): string | null {
  const [latest] = requests;
  return latest?.state === "rejected" ? (latest.reason ?? "") : null;
}

function formOf(inputs: RequestInputs, earlier: readonly EarlierRow[]): RequestView {
  const choices = choicesOf(inputs);
  const upgrade = upgradeOf(inputs, choices);
  if (upgrade === null && choices.length === 0)
    return { state: "nothing", line: nothingLine(inputs.page), earlier };
  const choosing = upgrade === null;
  return {
    ...{ state: "form", upgrade, earlier, instructions: inputs.instructions },
    methods: inputs.methods,
    choices: choosing ? choices : [],
    chosen: choosing ? chosenOf(inputs, choices) : null,
    payLine: payLineOf(upgrade, choices, inputs.priceLine),
    rejected: rejectedOf(inputs.requests),
  };
}

export function requestView(inputs: RequestInputs): RequestView {
  const waiting = inputs.requests.find((request) => request.state === "waiting");
  const earlier = inputs.requests
    .filter((request) => request !== waiting)
    .map((request) => earlierRow(request, inputs));
  if (waiting !== undefined)
    return { state: "waiting", request: waitingOf(waiting, inputs), earlier };
  return formOf(inputs, earlier);
}
