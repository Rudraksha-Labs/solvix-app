"use client";

import { useEffect, useState, type ReactNode } from "react";

import { MarkLoader, MarkShapes } from "./solvix-mark";
import styles from "./solvix-mark.module.css";

/** How long a page may take before its placeholder gives way to the loader (owner, 7 December 2026). */
export const SLOW_AFTER_MS = 1000;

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
 * A page that is coming, opened from inside Solvix (DS-20): its placeholder shapes at first; if it
 * is still not there after a second, the Solvix loader in the middle of the screen instead.
 */
export function PageLoading({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  return useAfter(SLOW_AFTER_MS) ? <MarkLoader /> : children;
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
      <span>Loading</span>
    </div>
  );
}
