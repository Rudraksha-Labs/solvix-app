/**
 * The movement primitives of the design system (section 11) as shared helpers. The keyframes and
 * classes live in src/app/globals.css; these say when movement may run. Movement is off when the
 * device asks for less motion or the Student switches Animations off (`data-motion="off"` on
 * <html>), and nothing but the timer and the saving sign moves inside a running test (an element
 * marked `data-running-test`) (stories 261 and 262).
 */

/** Every keyframe the design system names (11.1 and its small helpers). */
export const MOTION_PRIMITIVES = [
  "pop",
  "stamp",
  "ring",
  "coin",
  "tickin",
  "drop",
  "grow",
  "growy",
  "drawln",
  "seat",
  "hop",
  "bob",
  "pulse",
  "shimmer",
  "fade",
] as const;

export type MotionPrimitive = (typeof MOTION_PRIMITIVES)[number];

/** Movement is allowed here and now (browser only). */
export function motionAllowed(): boolean {
  if (document.documentElement.getAttribute("data-motion") === "off") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The theme may spread as a ripple from this button: movement allowed, outside a running test. */
export function rippleAllowed(from: HTMLElement | null): boolean {
  if (from?.closest("[data-running-test]") !== null) return false;
  return motionAllowed();
}

/**
 * How far the theme ripple must grow from this point to cover the screen: to its farthest corner,
 * no further, so its edge is seen moving for the whole ripple (owner, 6 December 2026).
 */
export function rippleReach(
  from: Readonly<{ x: number; y: number }>,
  screen: Readonly<{ width: number; height: number }>,
): number {
  const across = Math.max(from.x, screen.width - from.x);
  const down = Math.max(from.y, screen.height - from.y);
  return Math.hypot(across, down);
}

/** At most about eight items are staggered; the rest come with the last (11.1). */
const MOST_STAGGERED = 8;

/**
 * The style that places an item in a staggered entrance: `--i` times `--stagger`. Only for
 * setting on an element from the browser (`element.style.setProperty`); the Content Security
 * Policy refuses a `style` attribute written by the server, so pages use `stagger`.
 */
export function staggerStyle(index: number): { readonly "--i": string } {
  return { "--i": String(Math.min(index, MOST_STAGGERED)) };
}

/**
 * The attribute that places an item in a staggered entrance. globals.css turns `data-i` into
 * `--i`, so no `style` attribute is needed (the Content Security Policy refuses one).
 */
export function stagger(index: number): { readonly "data-i": string } {
  return { "data-i": staggerStyle(index)["--i"] };
}
