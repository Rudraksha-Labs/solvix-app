import { z } from "zod";

/**
 * Highlights in a Reading passage (ticket 20; story 88; design system 10.10 `.passage`): each is
 * a stretch of one paragraph, kept as where it starts and ends in that paragraph's text, so it
 * can be drawn again after a reload. Pure, so it is tested on its own.
 */

export type Highlight = {
  readonly passage: number;
  readonly paragraph: number;
  readonly from: number;
  readonly to: number;
};

export type Segment = { readonly text: string; readonly mark: Highlight | null };

/** The most stretches kept for one Attempt. */
export const HIGHLIGHTS_MAX = 500;

const place = z.number().int().min(0).max(100_000);

/** What the browser keeps, checked when read back (it may have been changed by hand). */
export const highlightsSchema = z
  .array(z.strictObject({ passage: place, paragraph: place, from: place, to: place }))
  .max(HIGHLIGHTS_MAX);

const sameParagraph = (one: Highlight, other: Highlight): boolean =>
  one.passage === other.passage && one.paragraph === other.paragraph;

const meets = (one: Highlight, other: Highlight): boolean =>
  sameParagraph(one, other) && one.from <= other.to && other.from <= one.to;

/** The list with a new stretch, joined with those of its paragraph that it overlaps or touches. */
export function addHighlight(list: readonly Highlight[], added: Highlight): readonly Highlight[] {
  if (added.to <= added.from) return list;
  const joined = list.filter((one) => meets(one, added));
  const from = Math.min(added.from, ...joined.map((one) => one.from));
  const to = Math.max(added.to, ...joined.map((one) => one.to));
  const kept = list.filter((one) => !meets(one, added));
  return [...kept, { ...added, from, to }].slice(-HIGHLIGHTS_MAX);
}

/** The list without the stretch pressed. */
export function removeHighlight(
  list: readonly Highlight[],
  removed: Highlight,
): readonly Highlight[] {
  return list.filter(
    (one) => !(sameParagraph(one, removed) && one.from === removed.from && one.to === removed.to),
  );
}

/** A paragraph's text cut into plain and highlighted pieces, in order. */
export function segmentsOf(text: string, marks: readonly Highlight[]): readonly Segment[] {
  const pieces: Segment[] = [];
  let done = 0;
  for (const mark of [...marks].sort((one, other) => one.from - other.from)) {
    const from = Math.max(mark.from, done);
    const to = Math.min(mark.to, text.length);
    if (to <= from) continue;
    if (from > done) pieces.push({ text: text.slice(done, from), mark: null });
    pieces.push({ text: text.slice(from, to), mark });
    done = to;
  }
  if (done < text.length) pieces.push({ text: text.slice(done), mark: null });
  return pieces;
}
