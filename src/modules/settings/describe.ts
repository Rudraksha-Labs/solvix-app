import { bandText, type BandRow, type BandTablesSetting } from "@/lib/forms/band-tables";
import {
  includedWords,
  MOCK_KIND_WORDS,
  MOCK_KINDS,
  monthsWords,
  priceWords,
  WRITING_MARKING_WORDS,
  type PremiumSetting,
  type TierSetting,
  type TiersSetting,
  type TrialSetting,
} from "@/lib/forms/settings";

import { methodPairs } from "./describe-methods";

/**
 * A Setting change in words for the history (story 241): one line for each value that changed,
 * what it is, and the old and the new value. Long text is not repeated: the payment instructions
 * are said to have changed, as the prototype does. The price line is short and shown in full.
 */
export type ChangeLine = { readonly what: string; readonly from: string; readonly to: string };

type Pair = readonly [what: string, from: string, to: string];

const EMPTY = "empty";
const orEmpty = (text: string): string => (text === "" ? EMPTY : text);

/** Only the pairs whose value changed. */
function changed(pairs: readonly Pair[]): ChangeLine[] {
  return pairs
    .filter(([, from, to]) => from !== to)
    .map(([what, from, to]) => ({ what, from, to }));
}

/** One Tier's values in words, labelled with the Tier's new name (its old name for a rename). */
function tierPairs(from: TierSetting, to: TierSetting): Pair[] {
  const named = (what: string) => `${to.name}: ${what}`;
  const allowances = MOCK_KINDS.map((kind): Pair => [
    named(`${MOCK_KIND_WORDS[kind]} a month`),
    String(from.allowance[kind]),
    String(to.allowance[kind]),
  ]);
  return [
    [`${from.name}: shown name`, from.name, to.name],
    [named("price"), priceWords(from.price), priceWords(to.price)],
    [named("description"), orEmpty(from.description), orEmpty(to.description)],
    ...allowances,
    [
      named("estimated Band Score"),
      includedWords(from.result.bandScore),
      includedWords(to.result.bandScore),
    ],
    [
      named("explanations"),
      includedWords(from.result.explanations),
      includedWords(to.result.explanations),
    ],
    [
      named("Writing Marking"),
      WRITING_MARKING_WORDS[from.result.writingMarking],
      WRITING_MARKING_WORDS[to.result.writingMarking],
    ],
  ];
}

export function describeTiers(from: TiersSetting, to: TiersSetting): ChangeLine[] {
  return changed([
    ...tierPairs(from[0], to[0]),
    ...tierPairs(from[1], to[1]),
    ...tierPairs(from[2], to[2]),
  ]);
}

export function describePremium(from: PremiumSetting, to: PremiumSetting): ChangeLine[] {
  const same = from.paymentInstructions === to.paymentInstructions;
  const said = (text: string, words: string) => (same ? "" : text === "" ? EMPTY : words);
  return changed([
    [
      "Payment instructions",
      said(from.paymentInstructions, "The earlier text"),
      said(to.paymentInstructions, "New text"),
    ],
    ["Price line", orEmpty(from.priceLine), orEmpty(to.priceLine)],
    ...methodPairs(from.paymentMethods, to.paymentMethods),
    [
      "Default Premium Period",
      monthsWords(from.defaultPeriodMonths),
      monthsWords(to.defaultPeriodMonths),
    ],
  ]);
}

/** The Trial in words; its Tier by the Tiers' names now. */
export function describeTrial(
  from: TrialSetting,
  to: TrialSetting,
  tiers: TiersSetting,
): ChangeLine[] {
  const tierName = (rank: number) => tiers[rank === 2 ? 2 : 1].name;
  return changed([
    ["Trial: Tier given", tierName(from.tierRank), tierName(to.tierRank)],
    ["Trial: number of days", String(from.days), String(to.days)],
  ]);
}

const TABLE_NAMES = { reading: "Reading", listening: "Listening" } as const;

const rowWords = (row: BandRow | undefined): string =>
  row === undefined ? "none" : `${bandText(row.band)} from ${String(row.from)} correct`;

/** One line for each row of a band table that changed, by its place in the table. */
function tablePairs(
  module: keyof typeof TABLE_NAMES,
  from: BandTablesSetting,
  to: BandTablesSetting,
): Pair[] {
  const rows = Math.max(from[module].length, to[module].length);
  return Array.from({ length: rows }, (_, index): Pair => [
    `${TABLE_NAMES[module]} band table, row ${String(index + 1)}`,
    rowWords(from[module][index]),
    rowWords(to[module][index]),
  ]);
}

export function describeBandTables(from: BandTablesSetting, to: BandTablesSetting): ChangeLine[] {
  return changed([...tablePairs("reading", from, to), ...tablePairs("listening", from, to)]);
}
