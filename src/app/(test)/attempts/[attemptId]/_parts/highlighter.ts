"use client";

import { useEffect, useRef, type RefObject } from "react";

import type { Highlight } from "@/components/test/highlights";
import { stretchesIn } from "@/components/test/selection";

/**
 * The highlighter (story 88; prototype: Reading test): while Highlight is on, the words selected
 * in the passage become highlights: when the pointer or a key is let go, and on a touch screen
 * once the selection has rested a moment (phones select with handles, not a drag).
 */

/** How long a touch selection rests before it is taken, in milliseconds. */
const TOUCH_REST_MS = 900;

/** The current selection inside the passage, as highlights; the selection is then cleared. */
export function takeSelection(
  root: Element | null,
  add: (list: readonly Highlight[]) => void,
): void {
  const selection = typeof window === "undefined" ? null : window.getSelection();
  if (root === null || selection === null || selection.rangeCount === 0) return;
  if (selection.isCollapsed) return;
  const stretches = stretchesIn(root, selection.getRangeAt(0));
  if (stretches.length === 0) return;
  selection.removeAllRanges();
  add(stretches);
}

const coarse = (): boolean =>
  typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;

/** On a touch screen, the selection is taken once it has rested. */
export function useTouchSelection(
  root: RefObject<Element | null>,
  on: boolean,
  add: (list: readonly Highlight[]) => void,
): void {
  const adding = useRef(add);
  useEffect(() => {
    adding.current = add;
  }, [add]);
  useEffect(() => {
    if (!on || !coarse()) return undefined;
    let wait = 0;
    const changed = (): void => {
      window.clearTimeout(wait);
      wait = window.setTimeout(() => {
        takeSelection(root.current, adding.current);
      }, TOUCH_REST_MS);
    };
    document.addEventListener("selectionchange", changed);
    return () => {
      window.clearTimeout(wait);
      document.removeEventListener("selectionchange", changed);
    };
  }, [root, on]);
}
