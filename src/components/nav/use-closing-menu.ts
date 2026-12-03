"use client";

import { useEffect, type RefObject } from "react";

/**
 * A small menu drawn as <details> (the profile menu, the Admin's menu; design system 10.15):
 * it closes on Escape, giving focus back to its button, on a press outside it, and when one of
 * its links is chosen (the page changes without the frame being drawn again).
 */

/** A press outside the menu, or on one of its links. */
function pressedAway(event: Event, details: HTMLDetailsElement): boolean {
  const { target } = event;
  if (!(event instanceof MouseEvent) || !(target instanceof Element)) return false;
  return !details.contains(target) || target.closest("a") !== null;
}

function isEscape(event: Event): boolean {
  return event instanceof KeyboardEvent && event.key === "Escape";
}

export function useClosingMenu(box: RefObject<HTMLDetailsElement | null>): void {
  useEffect(() => {
    const close = (event: Event): void => {
      const details = box.current;
      if (!details?.open) return;
      const escape = isEscape(event);
      if (!escape && !pressedAway(event, details)) return;
      details.open = false;
      if (escape) details.querySelector("summary")?.focus();
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, [box]);
}
