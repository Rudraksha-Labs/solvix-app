/**
 * The swipe rule for the payment pop-up (Payment Methods work, ticket 04; decision 242).
 *
 * A student swipes sideways to go from one payment method to the next.
 * A swipe moves one method when the finger goes 40 px or more, or moves fast
 * (a flick). Left moves on, right moves back. A movement that is more up or
 * down than sideways is not a swipe. The first and last methods stop the
 * swipe: it never wraps round.
 */

/** Distance in px that always counts as a swipe. */
export const SWIPE_MIN = 40;
/** Speed in px per ms that counts as a flick, however short. */
export const FLICK_SPEED = 0.35;
/** Sideways distance in px at which a drag starts to be a swipe. */
export const SIDEWAYS_START = 6;
/** Up-or-down distance in px over which a movement is not a swipe. */
export const UP_DOWN = 8;

/** One finger movement: sideways (dx) and up-or-down (dy) in px, over ms. */
export type Swipe = { readonly dx: number; readonly dy: number; readonly ms: number };

/** True when the movement is more up or down than sideways, and over 8 px. */
export function isUpOrDown(dx: number, dy: number): boolean {
  return Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > UP_DOWN;
}

/** The method index to show after the finger lifts. */
export function swipeTo(current: number, count: number, swipe: Swipe): number {
  const { dx, dy, ms } = swipe;
  if (dx === 0 || isUpOrDown(dx, dy)) return current;
  const speed = Math.abs(dx) / Math.max(1, ms);
  if (Math.abs(dx) < SWIPE_MIN && speed < FLICK_SPEED) return current;
  const step = dx < 0 ? 1 : -1;
  return Math.min(Math.max(current + step, 0), Math.max(count - 1, 0));
}
