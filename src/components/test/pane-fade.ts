"use client";

import { useEffect, type RefObject } from "react";

/**
 * A pane with no scrollbar shows there is more by fading at its bottom edge (DS-19; design
 * system 12.6): `data-more` is set while more lies below, and cleared at the end. Set on the
 * element itself, so scrolling never redraws the screen.
 */

/** Left over below the visible part before the fade stops, in pixels. */
const END_SLACK = 6;

export function hasMoreBelow(pane: HTMLElement): boolean {
  return pane.scrollHeight - pane.scrollTop - pane.clientHeight > END_SLACK;
}

export function useMoreBelow(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const pane = ref.current;
    if (pane === null) return undefined;
    const mark = (): void => {
      pane.toggleAttribute("data-more", hasMoreBelow(pane));
    };
    mark();
    pane.addEventListener("scroll", mark, { passive: true });
    const watcher = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(mark);
    watcher?.observe(pane);
    if (pane.firstElementChild !== null) watcher?.observe(pane.firstElementChild);
    return () => {
      pane.removeEventListener("scroll", mark);
      watcher?.disconnect();
    };
  }, [ref]);
}
