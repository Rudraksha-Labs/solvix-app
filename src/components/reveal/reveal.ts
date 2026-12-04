/**
 * A Result's reveal (design system 11.1, Reveal): numbers count up with an ease-out cubic and
 * confetti flies from the score, in the Module's colours, proportionate to the result. Pure, so
 * the movement is tested without a clock; the components only draw it.
 */

/** --dur-long: a count-up's length. */
export const COUNT_MS = 1100;
/** --dur-confetti: how long the confetti flies before its canvas removes itself. */
export const CONFETTI_MS = 1600;

/** The number shown at this point of a count-up (0 to 1), in steps of `step` (0.5 for a band). */
export function countValue(progress: number, value: number, step: number): number {
  const clamped = Math.min(1, Math.max(0, progress));
  const eased = 1 - (1 - clamped) ** 3;
  return Math.round((value * eased) / step) * step;
}

export type Celebration = "big" | "mid" | "small";

/** How many pieces fly: a big moment for a good result, a smaller, kinder one for a weak one. */
export const CONFETTI_COUNT: Readonly<Record<Celebration, number>> = {
  big: 90,
  mid: 50,
  small: 18,
};

export type Piece = {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly size: number;
  readonly angle: number;
  readonly spin: number;
  readonly color: string;
};

type Origin = { readonly x: number; readonly y: number };

/** The pieces, thrown up and out from the origin in the given colours. */
export function confettiPieces(
  count: number,
  origin: Origin,
  colors: readonly string[],
  random: () => number = Math.random,
): readonly Piece[] {
  return Array.from({ length: count }, (_, index) => {
    const direction = -Math.PI / 2 + (random() - 0.5) * Math.PI * 0.9;
    const speed = 380 + random() * 520;
    return {
      ...origin,
      vx: Math.cos(direction) * speed,
      vy: Math.sin(direction) * speed,
      size: 6 + random() * 6,
      angle: random() * Math.PI,
      spin: (random() - 0.5) * 12,
      color: colors[index % Math.max(1, colors.length)] ?? "",
    };
  });
}

const GRAVITY = 1400;
const DRAG = 0.6;

/** A piece after `seconds` more of flight: falling, slowing and turning. */
export function movedPiece(piece: Piece, seconds: number): Piece {
  const slowed = 1 - DRAG * seconds;
  return {
    ...piece,
    x: piece.x + piece.vx * seconds,
    y: piece.y + piece.vy * seconds,
    vx: piece.vx * slowed,
    vy: piece.vy * slowed + GRAVITY * seconds,
    angle: piece.angle + piece.spin * seconds,
  };
}
