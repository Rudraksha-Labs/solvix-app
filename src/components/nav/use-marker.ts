"use client";

import { useLayoutEffect, useState, type CSSProperties } from "react";

/**
 * The selected item's outline that slides from the old item to the new one (design system 11.3,
 * 10.14 and 13.1). It is placed over the item marked aria-current in the element it is attached
 * to. On first load, on a resize and when the fonts load it is placed without moving; on a change
 * of page it slides (with less motion it jumps, by CSS).
 */
type Marker = readonly [attach: (list: HTMLElement | null) => void, style: CSSProperties];

const HIDDEN: CSSProperties = { opacity: 0, transition: "none" };
/**
 * Before the page runs the marker has no style of its own (hidden by its CSS): the Content
 * Security Policy refuses a `style` attribute written by the server.
 */
const UNPLACED: CSSProperties = {};

function placeOf(list: HTMLElement | null, still: boolean): CSSProperties {
  const current = list?.querySelector<HTMLElement>('[aria-current="page"]');
  if (current === null || current === undefined || current.offsetWidth === 0) return HIDDEN;
  return {
    width: current.offsetWidth,
    height: current.offsetHeight,
    transform: `translate(${String(current.offsetLeft)}px, ${String(current.offsetTop)}px)`,
    opacity: 1,
    ...(still ? { transition: "none" } : {}),
  };
}

export function useMarker(currentId: string | undefined): Marker {
  const [list, setList] = useState<HTMLElement | null>(null);
  const [style, setStyle] = useState<CSSProperties>(UNPLACED);
  useLayoutEffect(() => {
    const placeStill = (): void => {
      setStyle(placeOf(list, true));
    };
    const place = (): void => {
      setStyle((before) => placeOf(list, before.opacity !== 1));
    };
    place();
    window.addEventListener("resize", placeStill);
    if ("fonts" in document) void document.fonts.ready.then(placeStill);
    return () => {
      window.removeEventListener("resize", placeStill);
    };
  }, [list, currentId]);
  return [setList, style];
}
