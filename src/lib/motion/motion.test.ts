/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import {
  MOTION_PRIMITIVES,
  motionAllowed,
  rippleAllowed,
  rippleReach,
  staggerStyle,
} from "./motion";

const GLOBALS = readFileSync(path.resolve(import.meta.dirname, "../../app/globals.css"), "utf8");

function stubLessMotion(less: boolean): void {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({ matches: query.includes("reduce") ? less : false })),
  );
}

afterEach(() => {
  document.documentElement.removeAttribute("data-motion");
  document.body.innerHTML = "";
});

describe("movement is allowed (story 261, design system 11.7)", () => {
  it("is on by default", () => {
    stubLessMotion(false);
    expect(motionAllowed()).toBe(true);
  });

  it("is off when the device asks for less motion", () => {
    stubLessMotion(true);
    expect(motionAllowed()).toBe(false);
  });

  it("is off when animations are switched off", () => {
    stubLessMotion(false);
    document.documentElement.setAttribute("data-motion", "off");
    expect(motionAllowed()).toBe(false);
  });
});

describe("the theme ripple (design system 11.5)", () => {
  function button(inside: string): HTMLElement {
    document.body.innerHTML = inside;
    const found = document.querySelector<HTMLElement>("button");
    if (found === null) throw new Error("no button");
    return found;
  }

  it("runs from a switch on an ordinary page", () => {
    stubLessMotion(false);
    expect(rippleAllowed(button("<div><button></button></div>"))).toBe(true);
  });

  it("never runs inside a test in progress (story 262)", () => {
    stubLessMotion(false);
    expect(rippleAllowed(button("<div data-running-test><button></button></div>"))).toBe(false);
  });

  it("never runs with less motion, or without a button to spread from", () => {
    stubLessMotion(true);
    expect(rippleAllowed(button("<button></button>"))).toBe(false);
    stubLessMotion(false);
    expect(rippleAllowed(null)).toBe(false);
  });
});

describe("the staggered entrance (design system 11.1)", () => {
  it("places each item 55 ms after the one before, up to about eight", () => {
    expect(staggerStyle(0)).toEqual({ "--i": "0" });
    expect(staggerStyle(3)).toEqual({ "--i": "3" });
    expect(staggerStyle(20)).toEqual({ "--i": "8" });
  });
});

describe("the movement primitives in the token file", () => {
  it.each(MOTION_PRIMITIVES)("defines @keyframes %s", (name) => {
    expect(GLOBALS).toContain(`@keyframes ${name} {`);
  });

  it("switches every animation and transition off with less motion and with Animations off", () => {
    const off = /animation: none !important;\s*transition: none !important;/;
    const device = GLOBALS.slice(GLOBALS.indexOf("@media (prefers-reduced-motion: reduce)"));
    const chosen = GLOBALS.slice(GLOBALS.indexOf('[data-motion="off"] *'));
    expect(device).toMatch(off);
    expect(chosen).toMatch(off);
  });

  it("keeps a running test still: no entrance inside it", () => {
    expect(GLOBALS).toMatch(/\[data-running-test\] \.enter/);
  });
});

// Owner, 6 December 2026: the ripple grows just far enough to cover the screen, so its edge is
// seen moving the whole time, slower and smoother.
describe("how far the theme ripple reaches", () => {
  it("reaches the corner farthest from where it starts", () => {
    expect(rippleReach({ x: 0, y: 0 }, { width: 300, height: 400 })).toBe(500);
    expect(rippleReach({ x: 300, y: 0 }, { width: 300, height: 400 })).toBe(500);
    expect(rippleReach({ x: 150, y: 200 }, { width: 300, height: 400 })).toBe(250);
  });

  it("is slower and eases in and out, from the token file", () => {
    expect(GLOBALS).toMatch(/--dur-theme: 0\.9s;/);
    expect(GLOBALS).toMatch(/animation: ripple var\(--dur-theme\) var\(--ease-theme\)/);
  });
});
