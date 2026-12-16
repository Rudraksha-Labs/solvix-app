import type { QuestionGroup } from "@/lib/test-format";

/**
 * The words around a gap that has no prompt of its own (owner, 16 December 2026, decision 217):
 * a Result says the line of the notes, the table's row or the flow chart's step the gap is in, in
 * place of "Gap 32 in the summary". The question's own gap is "……"; another question's gap in
 * the same line is its number, "(9)", so two gaps in one line are told apart. A heading above
 * the line ("Details of complaint:") is put before it. Pure.
 */

type Table = { readonly head?: readonly string[]; readonly rows: readonly (readonly string[])[] };

const ANY_GAP = /\{(\d+)\}/g;
const SENTENCE_END = /(?<=[.!?])\s+/;
const LONGEST = 140;
/** A line that leads the lines under it: it ends with a colon or a question mark. */
const HEADING = /[:?]$/;

/** The text with this gap as "……" and every other gap as its number. */
function marked(text: string, gap: string): string {
  return text
    .replace(ANY_GAP, (found, number: string) => (found === gap ? "……" : `(${number})`))
    .replace(/\s+/g, " ")
    .trim();
}

const hasGap = (line: string): boolean => line.search(ANY_GAP) >= 0;

/**
 * The line above that the gap's line belongs to: the nearest line with no gap, when the gap
 * stands alone on its line (a question and its answer lines) or when that line is a heading.
 */
function leadOf(lines: readonly string[], at: number, gap: string): string | null {
  const above = lines.slice(0, at).findLast((each) => each.trim() !== "" && !hasGap(each));
  if (above === undefined) return null;
  const alone = (lines[at] ?? "").trim() === gap;
  return alone || HEADING.test(above.trim()) ? above.trim() : null;
}

/** The line of the text the gap is in; a long line is cut to the gap's own sentence. */
function lineWith(text: string, gap: string): string | null {
  const lines = text.split("\n");
  const at = lines.findIndex((each) => each.includes(gap));
  const line = lines[at];
  if (line === undefined) return null;
  if (line.length > LONGEST)
    return marked(line.split(SENTENCE_END).find((each) => each.includes(gap)) ?? line, gap);
  const lead = leadOf(lines, at, gap);
  return lead === null ? marked(line, gap) : `${lead} ${marked(line, gap)}`;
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
  const cell = marked(row[column] ?? "", gap);
  return before === "" ? cell : `${marked(before, gap)}: ${cell}`;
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
