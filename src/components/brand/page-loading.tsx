"use client";

import { useEffect, useState, type ReactNode } from "react";

import { LOADER_WORDS, MarkLoader, MarkShapes } from "./solvix-mark";
import styles from "./solvix-mark.module.css";

/** How long the loader shows when the whole site is loaded or reloaded (owner, 7 December 2026). */
export const SPLASH_MS = 2000;

/** True once `ms` have passed since the piece was first shown. */
function useAfter(ms: number): boolean {
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPassed(true);
    }, ms);
    return () => {
      window.clearTimeout(timer);
    };
  }, [ms]);
  return passed;
}

/**
 * A page that is coming, opened from inside Solvix (DS-20): the Solvix loader in the middle of the
 * screen at once, with no wait (owner, 8 December 2026, decision 192; was after a second).
 */
export function PageLoading(): ReactNode {
  return <MarkLoader />;
}

/**
 * The loader over the whole screen for two seconds when Solvix is loaded or reloaded, one round
 * of the corner chase (owner, 7 December 2026). Drawn by the server so it shows at once; it lets
 * every press through and is hidden from screen readers, which read the page beneath.
 */
export function Splash(): ReactNode {
  if (useAfter(SPLASH_MS)) return null;
  return (
    <div className={styles["splash"]} aria-hidden="true" data-testid="splash">
      <MarkShapes moving="always" />
      <span>{LOADER_WORDS}</span>
    </div>
  );
}
