import type { Highlight } from "./highlights";

/**
 * The words a Student selected in the passage, as highlights (ticket 20; story 88): one stretch
 * for each paragraph the selection covers, measured in that paragraph's own text. A paragraph's
 * text is the element marked `data-paragraph` (with its passage in `data-passage`).
 */

/** How many characters of the paragraph come before a point in it. */
function placeIn(paragraph: Element, node: Node, offset: number): number {
  const before = document.createRange();
  before.selectNodeContents(paragraph);
  before.setEnd(node, offset);
  return before.toString().length;
}

function stretchOf(paragraph: Element, range: Range): Highlight | null {
  const passage = Number(paragraph.getAttribute("data-passage"));
  const number = Number(paragraph.getAttribute("data-paragraph"));
  const length = paragraph.textContent.length;
  const from = paragraph.contains(range.startContainer)
    ? placeIn(paragraph, range.startContainer, range.startOffset)
    : 0;
  const to = paragraph.contains(range.endContainer)
    ? placeIn(paragraph, range.endContainer, range.endOffset)
    : length;
  return to > from ? { passage, paragraph: number, from, to } : null;
}

/** The stretches a selection covers inside the passage, in order. */
export function stretchesIn(root: Element, range: Range): readonly Highlight[] {
  return [...root.querySelectorAll("[data-paragraph]")]
    .filter((paragraph) => range.intersectsNode(paragraph))
    .map((paragraph) => stretchOf(paragraph, range))
    .filter((stretch) => stretch !== null);
}
