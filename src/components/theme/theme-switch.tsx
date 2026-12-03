"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";

import styles from "./theme-switch.module.css";
import type { Theme, ThemeChoice } from "./theme";

/**
 * The light and dark switch (story 46; design system 10.18 and 11.5): a track with a sun and a
 * moon and a knob that slides. The new theme spreads as a ripple from the knob, except when the
 * device asks for less motion, animations are off or the browser cannot; then it changes at once.
 * Until chosen it follows the device; the choice is sent to be remembered.
 */

function deviceTheme(): Theme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function shownTheme(): Theme {
  const chosen = document.documentElement.getAttribute("data-theme");
  return chosen === "dark" || chosen === "light" ? chosen : deviceTheme();
}

function motionAllowed(): boolean {
  if (document.documentElement.getAttribute("data-motion") === "off") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Spread the theme as a circle from the button's centre (11.5), or set it at once. */
function applyTheme(theme: Theme, from: HTMLElement | null): void {
  const root = document.documentElement;
  const set = (): void => {
    root.setAttribute("data-theme", theme);
  };
  if (from === null || !motionAllowed() || !("startViewTransition" in document)) {
    set();
    return;
  }
  const box = from.getBoundingClientRect();
  root.style.setProperty("--ripple-x", `${String(box.left + box.width / 2)}px`);
  root.style.setProperty("--ripple-y", `${String(box.top + box.height / 2)}px`);
  document.startViewTransition(set);
}

const subscribe = (): (() => void) => () => undefined;

/** The theme shown now, and pressing: the other theme, spread from the button and remembered. */
function useTheme(onChoose: (choice: ThemeChoice) => Promise<unknown>): {
  readonly dark: boolean;
  readonly press: (from: HTMLElement | null) => void;
} {
  const initial = useSyncExternalStore(subscribe, shownTheme, () => "light" as const);
  const [chosen, setChosen] = useState<Theme | null>(null);
  const dark = (chosen ?? initial) === "dark";
  const press = (from: HTMLElement | null): void => {
    const next: Theme = dark ? "light" : "dark";
    setChosen(next);
    applyTheme(next, from);
    void onChoose({ theme: next });
  };
  return { dark, press };
}

export function ThemeSwitch({
  onChoose,
}: Readonly<{ onChoose: (choice: ThemeChoice) => Promise<unknown> }>): ReactNode {
  const { dark, press } = useTheme(onChoose);
  return (
    <button
      type="button"
      className={styles["switch"]}
      aria-pressed={dark}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      onClick={(event) => {
        press(event.currentTarget);
      }}
    >
      <span className={styles["track"]} aria-hidden="true">
        <SunAndMoon />
        <span className={styles["knob"]} />
      </span>
    </button>
  );
}

function SunAndMoon(): ReactNode {
  return (
    <>
      <svg viewBox="0 0 24 24" className={styles["sun"]}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
      <svg viewBox="0 0 24 24" className={styles["moon"]}>
        <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
      </svg>
    </>
  );
}
