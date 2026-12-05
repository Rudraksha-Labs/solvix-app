/**
 * The geometry of the Progress charts (ticket 36; design system 10.21): straight scales from
 * values to pixels, the band axis and its half bands. Pure.
 */

/** The top of every band axis. */
export const BAND_TOP = 9;
/** The bottom of the band axis, unless a band is lower (stories 144 and 146: bands 4 to 9). */
export const BAND_BOTTOM = 4;

const DAY_MS = 24 * 60 * 60 * 1000;

/** A straight scale from [d0, d1] to [r0, r1]; a domain of one value maps to the middle. */
export function linear(
  domain: readonly [number, number],
  range: readonly [number, number],
): (value: number) => number {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  if (d1 === d0) return () => (r0 + r1) / 2;
  return (value) => r0 + ((value - d0) / (d1 - d0)) * (r1 - r0);
}

/** The lowest band the axis shows: 4, or the whole band under a lower one. */
export function bandBottom(bands: readonly number[]): number {
  return Math.min(BAND_BOTTOM, Math.floor(Math.min(BAND_TOP, ...bands)));
}

/** Every half band from the bottom to 9. */
export function halfBands(bottom: number): readonly number[] {
  return Array.from({ length: (BAND_TOP - bottom) * 2 + 1 }, (_, index) => bottom + index / 2);
}

/** The time axis: a day either side of the points, so none sits on an edge. */
export function timeDomain(times: readonly number[]): readonly [number, number] {
  if (times.length === 0) return [0, DAY_MS];
  return [Math.min(...times) - DAY_MS, Math.max(...times) + DAY_MS];
}

/** Whole steps from 0 to a top of at least `least`. */
export function countSteps(top: number, least: number): readonly number[] {
  return Array.from({ length: Math.max(top, least) + 1 }, (_, index) => index);
}

/** A number for an SVG attribute, to a tenth. */
export function px(value: number): string {
  return (Math.round(value * 10) / 10).toFixed(1);
}
