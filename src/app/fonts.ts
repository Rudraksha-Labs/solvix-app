import { Albert_Sans, Fredoka, Literata } from "next/font/google";

/**
 * The three families of the design system (3.1), self-hosted by next/font at build time: the
 * browser never asks Google for them. Each is a CSS variable the tokens in globals.css read.
 */
export const fredoka = Fredoka({
  subsets: ["latin"],
  weight: "variable",
  display: "swap",
  variable: "--font-fredoka",
});

export const albertSans = Albert_Sans({
  subsets: ["latin"],
  weight: "variable",
  display: "swap",
  variable: "--font-albert-sans",
});

/** For passages and Writing only; not preloaded, so pages without them never fetch it. */
export const literata = Literata({
  subsets: ["latin"],
  weight: "variable",
  axes: ["opsz"],
  display: "swap",
  preload: false,
  variable: "--font-literata",
});

export const FONT_VARIABLES = [fredoka.variable, albertSans.variable, literata.variable].join(" ");
