"use client";

import { useEffect } from "react";

/**
 * The light that follows the pointer across Home's Module tiles, today's pick and the test left
 * running (design system 10.2 `.lit`; decision 137; story 276): it sets where the pointer is on
 * the piece marked `data-lit` under it, and the piece's own CSS draws the glow on pointer devices
 * only. It changes nothing else, so it never delays an action.
 */
export function placeLight(event: Pick<PointerEvent, "target" | "clientX" | "clientY">): void {
  if (!(event.target instanceof Element)) return;
  const piece = event.target.closest<HTMLElement>("[data-lit]");
  if (piece === null) return;
  const box = piece.getBoundingClientRect();
  piece.style.setProperty("--mx", `${String(event.clientX - box.left)}px`);
  piece.style.setProperty("--my", `${String(event.clientY - box.top)}px`);
}

export function PointerLight(): null {
  useEffect(() => {
    document.addEventListener("pointermove", placeLight, { passive: true });
    return () => {
      document.removeEventListener("pointermove", placeLight);
    };
  }, []);
  return null;
}
