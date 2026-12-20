"use client";

import { useRef, type PointerEvent, type RefObject } from "react";

import { isUpOrDown, SIDEWAYS_START, swipeTo } from "./swipe";

/**
 * The swipe in the payment pop-up (Payment Methods work, ticket 04; stories 31 to 35; decision
 * 242): the slides follow the finger (touch or mouse); when it lifts, or the browser cancels the
 * movement, `swipeTo` decides the method shown. A movement more up-or-down than sideways is left
 * to the page. With Animations off the slide changes at once (the global less-motion rule).
 */

type Drag = { x: number; y: number; t: number; moved: boolean };

export type SwipeHandlers = {
  readonly onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  readonly onPointerMove: (event: PointerEvent<HTMLElement>) => void;
  readonly onPointerUp: (event: PointerEvent<HTMLElement>) => void;
  readonly onPointerCancel: (event: PointerEvent<HTMLElement>) => void;
};

function follow(track: HTMLElement, dx: number | null): void {
  if (dx === null) {
    track.style.removeProperty("--pay-drag");
    delete track.dataset["dragging"];
    return;
  }
  track.dataset["dragging"] = "true";
  track.style.setProperty("--pay-drag", `${String(dx)}px`);
}

/** Starts the swipe once the finger has moved sideways enough; false when it is not a swipe. */
function started(drag: Drag, event: PointerEvent<HTMLElement>): boolean | null {
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (isUpOrDown(dx, dy)) return false;
  if (Math.abs(dx) < SIDEWAYS_START) return null;
  if (typeof event.currentTarget.setPointerCapture === "function")
    event.currentTarget.setPointerCapture(event.pointerId);
  return true;
}

export function useSwipe(
  track: RefObject<HTMLElement | null>,
  place: { readonly at: number; readonly count: number },
  onAt: (index: number) => void,
): SwipeHandlers {
  const drag = useRef<Drag | null>(null);
  const lift = (event: PointerEvent<HTMLElement>) => {
    const was = drag.current;
    drag.current = null;
    if (was === null || !was.moved || track.current === null) return;
    follow(track.current, null);
    const swipe = { dx: event.clientX - was.x, dy: 0, ms: performance.now() - was.t };
    onAt(swipeTo(place.at, place.count, swipe));
  };
  return {
    onPointerDown: (event) => {
      if (place.count < 2 || (event.pointerType === "mouse" && event.button !== 0)) return;
      drag.current = { x: event.clientX, y: event.clientY, t: performance.now(), moved: false };
    },
    onPointerMove: (event) => {
      const now = drag.current;
      if (now === null || track.current === null) return;
      if (!now.moved) {
        const start = started(now, event);
        if (start === false) drag.current = null;
        if (start !== true) return;
        now.moved = true;
      }
      follow(track.current, event.clientX - now.x);
    },
    onPointerUp: lift,
    onPointerCancel: lift,
  };
}
