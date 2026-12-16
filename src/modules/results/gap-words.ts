import type { QuestionGroup } from "@/lib/test-format";

/**
 * The words around a gap that has no prompt of its own (owner, 16 December 2026, decision 217):
 * a Result says the line of the notes, the table's row or the flow chart's step the gap is in,
 * with the gap as "……", in place of "Gap 32 in the summary". Pure.
 */

const ANY_GAP = /\{\d+\}/g;
const SENTENCE_END = /(?<=[.!?])\s+/;
const LONGEST = 140;

const marked = (text: string): string => text.replace(ANY_GAP, "……").replace(/\s+/g, " ").trim();

/** The line of the text the gap is in; a long line is cut to the gap's own sentence. */
function lineWith(text: string, gap: string): string | null {
  const line = text.split("\n").find((each) => each.includes(gap));
  if (line === undefined) return null;
  if (line.length <= LONGEST) return marked(line);
  return marked(line.split(SENTENCE_END).find((each) => each.includes(gap)) ?? line);
}

/** The table's row the gap is in, cell by cell. */
function rowWith(rows: readonly (readonly string[])[], gap: string): string | null {
  const row = rows.find((cells) => cells.some((cell) => cell.includes(gap)));
  return row === undefined ? null : marked(row.filter((cell) => cell.trim() !== "").join(" · "));
}

/** The words around a gap, or null when the group's text does not hold it. */
export function gapWords(group: QuestionGroup, number: number): string | null {
  const gap = `{${String(number)}}`;
  if ("table" in group) return rowWith(group.table.rows, gap);
  if ("steps" in group)
    return lineWith(group.steps.filter((step) => step.includes(gap)).join("\n"), gap);
  if ("text" in group && typeof group.text === "string") return lineWith(group.text, gap);
  return null;
}
