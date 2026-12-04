import { bandText } from "@/lib/forms/band-tables";

import { FLOOR_WORDS, type Cap, type CapReason, type CriterionIndex } from "./bands";
import type { CountedFacts } from "./facts";

/**
 * The counted facts in plain words, under the Criterion they feed (story 129; prototype: Writing
 * Result with Marking): "268 words of 250 asked", "5 paragraphs", "4 spelling mistakes: ...".
 * A limit a fact put on the band says so. Pure.
 */

const plural = (count: number, one: string, many = `${one}s`): string =>
  `${String(count)} ${count === 1 ? one : many}`;

const CAP_WORDS: Readonly<Record<CapReason, string>> = {
  "under-length": "Under the words asked",
  paragraphs: "One paragraph only",
  linking: "No linking words",
  spelling: "Many spelling mistakes",
  variety: "Few different words",
  sentences: "Very long sentences",
};

export function capWords(cap: Cap): string {
  return `${CAP_WORDS[cap.reason]}, so this band is at most ${bandText(cap.band)}`;
}

function taskLines(facts: CountedFacts): readonly string[] {
  const { words, minWords } = facts;
  return [
    words >= minWords
      ? `${plural(words, "word")} of ${String(minWords)} asked`
      : `${plural(words, "word")}, under the ${String(minWords)} asked`,
  ];
}

function coherenceLines(facts: CountedFacts): readonly string[] {
  const { total, different } = facts.linking;
  return [
    plural(facts.paragraphs, "paragraph"),
    total === 0
      ? "No linking words found"
      : `${plural(total, "linking word")}, ${String(different)} different`,
  ];
}

function lexicalLines(facts: CountedFacts): readonly string[] {
  const { count, words } = facts.spelling;
  const repeated = facts.repeated.map((item) => `${item.word} (${plural(item.times, "time")})`);
  return [
    `${String(facts.variety)}% different words`,
    count === 0
      ? "No spelling mistakes found"
      : `${plural(count, "spelling mistake")}: ${words.join(", ")}`,
    ...(repeated.length === 0 ? [] : [`Used most: ${repeated.join(", ")}`]),
  ];
}

function grammarLines(facts: CountedFacts): readonly string[] {
  if (facts.sentences === 0) return ["No sentences found"];
  const average = Math.round(facts.words / facts.sentences);
  return [`${plural(facts.sentences, "sentence")}, ${plural(average, "word")} each on average`];
}

const LINES: Readonly<Record<CriterionIndex, (facts: CountedFacts) => readonly string[]>> = {
  0: taskLines,
  1: coherenceLines,
  2: lexicalLines,
  3: grammarLines,
};

/** The facts under one Criterion, then any limit they put on its band. */
export function factLines(
  criterion: CriterionIndex,
  facts: CountedFacts,
  caps: readonly Cap[],
): readonly string[] {
  return [...LINES[criterion](facts), ...caps.map(capWords)];
}

/** Why every Criterion has the floor's band, said once for the task. */
export function floorWords(reason: "nothing" | "few-words"): string {
  return reason === "nothing"
    ? "Nothing was written for this task, so every Criterion is band 0."
    : `Answers of ${String(FLOOR_WORDS)} words or fewer are given band 1 on every Criterion, so this one was not sent for Marking.`;
}
