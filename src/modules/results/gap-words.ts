import type { QuestionGroup } from "@/lib/test-format";

/**
 * The words around a gap that has no prompt of its own (owner, 16 December 2026, decision 217):
 * a Result says the line of the notes, the table's row or the flow chart's step the gap is in,
 * with the gap as "……", in place of "Gap 32 in the summary". Pure.
 */

type Table = { readonly head?: readonly string[]; readonly rows: readonly (readonly string[])[] };

const ANY_GAP = /\{\d+\}/g;
const SENTENCE_END = /(?<=[.!?])\s+/;
const LONGEST = 140;

const marked = (text: string): string => text.replace(ANY_GAP, "……").replace(/\s+/g, " ").trim();

const ONLY_GAPS = /^[\s…]*$/;

/**
 * A gap alone on its line says nothing ("……"), so the nearest line above with words of its own
 * (the question that the gap answers) is put before it: "Name TWO characteristics. ……".
 */
function withQuestion(lines: readonly string[], at: number, words: string): string {
  if (!ONLY_GAPS.test(words)) return words;
  const above = lines.slice(0, at).findLast((each) => !ONLY_GAPS.test(marked(each)));
  return above === undefined ? words : `${marked(above)} ……`;
}

/** The line of the text the gap is in; a long line is cut to the gap's own sentence. */
function lineWith(text: string, gap: string): string | null {
  const lines = text.split("\n");
  const at = lines.findIndex((each) => each.includes(gap));
  const line = lines[at];
  if (line === undefined) return null;
  if (line.length <= LONGEST) return withQuestion(lines, at, marked(line));
  return marked(line.split(SENTENCE_END).find((each) => each.includes(gap)) ?? line);
}

/**
 * The table's cell the gap is in, with its column's heading and its row's first cell: "Europe:
 * ……". A row of many gaps would else read the same for each of them.
 */
function rowWith(table: Table, gap: string): string | null {
  const row = table.rows.find((cells) => cells.some((cell) => cell.includes(gap)));
  if (row === undefined) return null;
  const column = row.findIndex((cell) => cell.includes(gap));
  const names = [column > 0 ? row[0] : "", table.head?.[column] ?? ""];
  const before = names.filter((name) => name !== undefined && name.trim() !== "").join(" · ");
  const cell = marked(row[column] ?? "");
  return before === "" ? cell : `${marked(before)}: ${cell}`;
}

/** The words around a gap, or null when the group's text does not hold it. */
export function gapWords(group: QuestionGroup, number: number): string | null {
  const gap = `{${String(number)}}`;
  if ("table" in group) return rowWith(group.table, gap);
  if ("steps" in group)
    return lineWith(group.steps.filter((step) => step.includes(gap)).join("\n"), gap);
  if ("text" in group && typeof group.text === "string") return lineWith(group.text, gap);
  return null;
}
