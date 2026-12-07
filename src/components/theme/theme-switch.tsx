"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";

import { rippleAllowed, rippleReach } from "@/lib/motion";

import styles from "./theme-switch.module.css";
import type { Theme, ThemeChoice } from "./theme";

/**
 * The light and dark switch (story 46; design system 10.18 and 11.5): a track with a sun and a
 * moon and a knob that slides. The new theme spreads as a ripple from the knob, except inside a
 * running test, when the device asks for less motion, animations are off or the browser cannot;
 * then it changes at once. It never flickers: no colour glides during the change (story 278).
 * Until chosen it follows the device; the choice is sent to be remembered.
 */

function deviceTheme(): Theme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function shownTheme(): Theme {
  const chosen = document.documentElement.getAttribute("data-theme");
  return chosen === "dark" || chosen === "light" ? chosen : deviceTheme();
}

/** Only one change of theme at a time: a second press during a ripple waits for the first. */
const CHANGING = "data-theme-changing";

function changing(): boolean {
  return document.documentElement.hasAttribute(CHANGING);
}

/** No colour glides while the theme changes (11.5, no flicker); back on two frames after. */
function calmOn(): void {
  document.documentElement.classList.add("theme-switching");
}

function calmOff(): void {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (!changing()) document.documentElement.classList.remove("theme-switching");
    });
  });
}

/** Spread the theme as a circle from the button's centre (11.5); the switch is drawn above it. */
function ripple(set: () => void, from: HTMLElement): void {
  const root = document.documentElement;
  const box = from.getBoundingClientRect();
  const centre = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  const screen = { width: window.innerWidth, height: window.innerHeight };
  root.style.setProperty("--ripple-x", `${String(centre.x)}px`);
  root.style.setProperty("--ripple-y", `${String(centre.y)}px`);
  root.style.setProperty("--ripple-r", `${String(Math.ceil(rippleReach(centre, screen)))}px`);
  from.style.viewTransitionName = "theme-switch";
  root.setAttribute(CHANGING, "");
  const done = (): void => {
    root.removeAttribute(CHANGING);
    from.style.viewTransitionName = "";
    calmOff();
  };
  document.startViewTransition(set).finished.then(done, done);
}

/** Set the theme on <html>: as a ripple where movement is allowed, otherwise at once. */
function applyTheme(theme: Theme, from: HTMLElement | null): void {
  const set = (): void => {
    document.documentElement.setAttribute("data-theme", theme);
  };
  calmOn();
  if (from === null || !rippleAllowed(from) || !("startViewTransition" in document)) {
    set();
    calmOff();
    return;
  }
  ripple(set, from);
}

/** Told whenever the theme on <html> changes, so every switch on the page shows the same. */
function subscribe(changed: () => void): () => void {
  const watcher = new MutationObserver(changed);
  watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => {
    watcher.disconnect();
  };
}

/** The theme shown now, kept in step with <html>. */
export function useShownTheme(): Theme {
  return useSyncExternalStore(subscribe, shownTheme, () => "light" as const);
}

/** The theme shown now, and pressing: the other theme, spread from the button and remembered. */
function useTheme(onChoose: (choice: ThemeChoice) => Promise<unknown>): {
  readonly dark: boolean;
  readonly press: (from: HTMLElement | null) => void;
} {
  const shown = useShownTheme();
  // The choice is shown at once, until the page's theme changes (by this press or another switch).
  const [chosen, setChosen] = useState<{ theme: Theme; over: Theme } | null>(null);
  const dark = (chosen !== null && chosen.over === shown ? chosen.theme : shown) === "dark";
  const press = (from: HTMLElement | null): void => {
    if (changing()) return;
    const next: Theme = dark ? "light" : "dark";
    setChosen({ theme: next, over: shown });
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
