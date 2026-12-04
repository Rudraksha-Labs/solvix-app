"use client";

import { useEffect, type ReactNode, type RefObject } from "react";

import { motionAllowed } from "@/lib/motion";

import styles from "./confetti.module.css";
import {
  CONFETTI_COUNT,
  CONFETTI_MS,
  confettiPieces,
  movedPiece,
  type Celebration,
  type Piece,
} from "./reveal";

/** The Module's colours, read from the element the confetti flies from (tokens only, DS-1). */
const COLOR_TOKENS = ["--m", "--m-edge", "--ink", "--m-soft", "--brand"] as const;

function colorsOf(element: HTMLElement): readonly string[] {
  const style = getComputedStyle(element);
  return COLOR_TOKENS.map((token) => style.getPropertyValue(token).trim()).filter(Boolean);
}

function draw(context: CanvasRenderingContext2D, pieces: readonly Piece[]): void {
  context.clearRect(0, 0, context.canvas.width, context.canvas.height);
  for (const piece of pieces) {
    context.save();
    context.translate(piece.x, piece.y);
    context.rotate(piece.angle);
    context.fillStyle = piece.color;
    context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
    context.restore();
  }
}

/** Throw the confetti from the element on a canvas that takes no input and removes itself. */
function burst(element: HTMLElement, size: Celebration): () => void {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (context === null) return () => undefined;
  const box = element.getBoundingClientRect();
  canvas.className = styles["canvas"] ?? "";
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas, { width: window.innerWidth, height: window.innerHeight });
  document.body.append(canvas);
  const origin = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  return fly(context, confettiPieces(CONFETTI_COUNT[size], origin, colorsOf(element)));
}

/** Move and draw the pieces each frame until the time is up, then remove the canvas. */
function fly(context: CanvasRenderingContext2D, thrown: readonly Piece[]): () => void {
  let pieces = thrown;
  let frame = 0;
  let last = performance.now();
  const end = last + CONFETTI_MS;
  const tick = (now: number) => {
    pieces = pieces.map((piece) => movedPiece(piece, (now - last) / 1000));
    last = now;
    draw(context, pieces);
    if (now < end) frame = requestAnimationFrame(tick);
    else context.canvas.remove();
  };
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    context.canvas.remove();
  };
}

/**
 * Confetti for a Result (design system 11.1, Reveal), thrown from `from` after `delay`: never
 * with less motion (11.7), and never blocking anything. Draws nothing in the page itself.
 */
export function Confetti({
  from,
  size,
  delay,
}: Readonly<{
  from: RefObject<HTMLElement | null>;
  size: Celebration;
  delay: number;
}>): ReactNode {
  useEffect(() => {
    if (!motionAllowed()) return undefined;
    let stop: () => void = () => undefined;
    const timer = window.setTimeout(() => {
      if (from.current !== null) stop = burst(from.current, size);
    }, delay);
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [from, size, delay]);
  return null;
}
