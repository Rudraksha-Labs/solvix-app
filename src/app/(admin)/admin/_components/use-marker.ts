"use client";

import { useLayoutEffect, useState, type CSSProperties } from "react";

/**
 * The selected item's outline that slides from the old item to the new one (design system 11.3
 * and 13.1). It is placed over the item marked aria-current in the list it is attached to, again on
 * a change of page and when the window changes size (with less motion it jumps, by CSS).
 */
type Marker = readonly [attach: (list: HTMLElement | null) => void, style: CSSProperties];

function placeOf(list: HTMLElement | null): CSSProperties {
  const current = list?.querySelector<HTMLElement>('[aria-current="page"]');
  if (current === null || current === undefined || current.offsetWidth === 0) return { opacity: 0 };
  return {
    width: current.offsetWidth,
    height: current.offsetHeight,
    transform: `translate(${String(current.offsetLeft)}px, ${String(current.offsetTop)}px)`,
    opacity: 1,
  };
}

export function useMarker(currentId: string | undefined): Marker {
  const [list, setList] = useState<HTMLElement | null>(null);
  const [style, setStyle] = useState<CSSProperties>({ opacity: 0 });
  useLayoutEffect(() => {
    const place = (): void => {
      setStyle(placeOf(list));
    };
    place();
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
    };
  }, [list, currentId]);
  return [setList, style];
}
