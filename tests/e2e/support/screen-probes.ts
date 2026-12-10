/**
 * What the screen pass (ticket 45) measures inside a page. Each probe is handed to
 * page.evaluate, so it must hold everything it uses: no imports, no outside helpers. Each answers
 * with short lines naming the element and the problem, so a failure says where to look.
 */

/** A short name for an element in a report: its tag, its label or text, its class. */
export type Problem = string;

/** The controls a person presses (DS-15). */
export const CONTROLS =
  'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="tab"], [role="button"], [role="switch"]';

/**
 * Layout at this width and theme (DS-14, DS-15, DS-19, DS-2): sideways scroll, a sideways row
 * of controls that could show a scrollbar, controls smaller than 44 px, and spacing off the --sp-* scale.
 */
export function layoutProblems(controls: string): Problem[] {
  const is = {
    named: (element: Element): string => {
      const label = element.getAttribute("aria-label") ?? element.textContent;
      const kind = typeof element.className === "string" ? element.className.split(" ")[0] : "";
      return `${element.tagName.toLowerCase()}.${kind ?? ""} "${label.trim().slice(0, 30)}"`;
    },
    shown: (element: Element): boolean =>
      element.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
      element.closest("[inert], [aria-hidden='true']") === null,
    tooSmall: (element: Element): boolean => {
      const target = element.matches("input[type=radio], input[type=checkbox]")
        ? (element.closest("label") ?? element)
        : element;
      const box = target.getBoundingClientRect();
      if (
        box.width <= 1 ||
        box.height <= 1 ||
        target.matches('a[href="#main"], a[href="#admin-main"]')
      )
        return false;
      return Math.min(box.width, box.height) < 43.5;
    },
    // DS-2 and section 4: the --sp-* steps; besides them only a piece's edge kept below it as
    // margin-bottom (a --d-* depth, 6.1), the page column's side padding (--page-pad, 4), and
    // the credit line's margin-top: auto, which pushes it to the column's end (10.23).
    offScale: (element: Element): string[] => {
      const style = getComputedStyle(element);
      const pads = ["--page-pad", "--page-pad-lg"].map(
        (token) => Number.parseFloat(style.getPropertyValue(token)) * 16,
      );
      const allowed = (name: string): number[] => [
        ...[0, 1, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48],
        ...(name === "margin-bottom" ? [3, 5, 6] : []),
        ...(name === "padding-left" || name === "padding-right" ? pads : []),
      ];
      const names = [
        ...["padding-top", "padding-right", "padding-bottom", "padding-left"],
        ...(element.matches("footer[class*='credit']") ? [] : ["margin-top"]),
        ...["margin-bottom", "row-gap", "column-gap"],
      ];
      return names.filter((name) => {
        const size = Math.abs(Number.parseFloat(style.getPropertyValue(name)));
        const near = allowed(name).some((step) => Math.abs(step - size) < 0.6);
        return !Number.isNaN(size) && size <= 48 && !near;
      });
    },
    /** A sideways row of controls (filters, tabs) shows no scrollbar; tables and panes may. */
    scrollbar: (element: Element): boolean => {
      const style = getComputedStyle(element);
      const sideways = /auto|scroll/.test(style.overflowX) && !/auto|scroll/.test(style.overflowY);
      const table = element.querySelector("table") !== null;
      return sideways && !table && style.scrollbarWidth !== "none";
    },
  };
  const root = document.documentElement;
  const all = [root, ...document.querySelectorAll("body *")].filter(is.shown);
  return [
    ...(root.scrollWidth > root.clientWidth
      ? [`sideways scroll: ${String(root.scrollWidth)} px`]
      : []),
    ...all
      .filter(is.scrollbar)
      .map((element) => `a sideways row shows a scrollbar: ${is.named(element)}`),
    ...all
      .filter((element) => element.matches(controls) && is.tooSmall(element))
      .map((element) => `under 44 px: ${is.named(element)}`),
    ...all.flatMap((element) =>
      is.offScale(element).map((name) => `${name} off the scale: ${is.named(element)}`),
    ),
  ];
}

/**
 * The Help button covers nothing (story 165; design system 10.19 and 12, rule 3): with the page
 * scrolled to its end, no control or heading lies under it, so it is never over the bottom bar's
 * items or a page's last action. (Part way down, content passes under a floating button.) Empty
 * when there is no Help button.
 */
export async function helpButtonCovers(): Promise<Problem[]> {
  const help = document.querySelector('[aria-label="Get help or report a problem"]');
  if (help === null) return [];
  window.scrollTo(0, document.documentElement.scrollHeight);
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  const box = help.getBoundingClientRect();
  const under = [...document.querySelectorAll("a[href], button, input, select, textarea, h1, h2")]
    .filter((element) => element !== help && !help.contains(element))
    .filter((element) => element.checkVisibility({ visibilityProperty: true }))
    .filter((element) => {
      const other = element.getBoundingClientRect();
      const across = Math.min(box.right, other.right) - Math.max(box.left, other.left);
      const down = Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top);
      return other.width > 1 && other.height > 1 && across > 1 && down > 1;
    });
  window.scrollTo(0, 0);
  return under.map(
    (element) =>
      `the Help button covers ${element.tagName.toLowerCase()} "${element.textContent.trim().slice(0, 30)}"`,
  );
}

/**
 * Text contrast (DS-22, WCAG AA): every piece of shown text against the ground under it, 4.5 : 1,
 * or 3 : 1 for large text. Colours are read through a canvas, so any colour notation works.
 * Text on a picture or gradient, and disabled controls, are left out (no ground to measure).
 */
export function contrastProblems(): Problem[] {
  const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (canvas === null) return ["no canvas to read colours with"];
  const colour = {
    rgba: (written: string): number[] => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = written;
      canvas.fillRect(0, 0, 1, 1);
      return [...canvas.getImageData(0, 0, 1, 1).data].map((part, index) =>
        index === 3 ? part / 255 : part,
      );
    },
    over: (top: number[], below: number[]): number[] => {
      const alpha = top[3] ?? 1;
      return [0, 1, 2].map((i) => (top[i] ?? 0) * alpha + (below[i] ?? 0) * (1 - alpha)).concat(1);
    },
    ground: (element: Element | null): number[] | null => {
      if (element === null) return colour.rgba(getComputedStyle(document.body).backgroundColor);
      const style = getComputedStyle(element);
      if (style.backgroundImage !== "none") return null;
      const own = colour.rgba(style.backgroundColor);
      if ((own[3] ?? 0) > 0.98) return own;
      const below = colour.ground(element.parentElement);
      return below === null ? null : colour.over(own, below);
    },
    light: (seen: number[]): number => {
      const linear = [0, 1, 2].map((i) => {
        const part = (seen[i] ?? 0) / 255;
        return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
    },
    ratio: (element: Element): number | null => {
      const under = colour.ground(element);
      if (under === null) return null;
      const seen = colour.over(colour.rgba(getComputedStyle(element).color), under);
      const sorted = [colour.light(seen), colour.light(under)].sort((a, b) => b - a);
      return ((sorted[0] ?? 0) + 0.05) / ((sorted[1] ?? 0) + 0.05);
    },
    needed: (element: Element): number => {
      const style = getComputedStyle(element);
      const size = Number.parseFloat(style.fontSize);
      const bold = Number.parseInt(style.fontWeight, 10) >= 700;
      return size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
    },
  };
  const texts = [...document.querySelectorAll("body *")].filter(
    (element) =>
      [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim()) &&
      element.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
      element.closest(":disabled, [aria-disabled='true'], [aria-hidden='true'], .sr-only") ===
        null &&
      element.getBoundingClientRect().width > 1,
  );
  return texts.flatMap((element) => {
    const found = colour.ratio(element);
    if (found === null || found >= colour.needed(element) - 0.05) return [];
    return [`contrast ${found.toFixed(2)} : 1 for "${element.textContent.trim().slice(0, 30)}"`];
  });
}

/**
 * With less motion the page is complete (DS-12): no animation still running, and no text left
 * invisible waiting for an entrance that will not come.
 */
export function motionProblems(): Problem[] {
  const running = document
    .getAnimations()
    .filter((animation) => animation.playState === "running")
    .filter((animation) => {
      const timing = animation.effect?.getComputedTiming();
      return Number(timing?.duration ?? 0) > 1 || timing?.iterations === Infinity;
    })
    .map((animation) => {
      const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
      const name = animation instanceof CSSAnimation ? animation.animationName : "an animation";
      return `still moving: ${name} on ${target?.tagName.toLowerCase() ?? "?"}.${target?.className ?? ""}`;
    });
  const hidden = [...document.querySelectorAll("main *")]
    .filter((element) => element.textContent.trim() !== "")
    .filter((element) => getComputedStyle(element).opacity === "0")
    .filter((element) => element.closest(".sr-only, [aria-hidden='true']") === null)
    .map((element) => `left invisible: "${element.textContent.trim().slice(0, 30)}"`);
  return [...running, ...hidden];
}

/** The focused element shows a ring (DS-16): an outline or a box shadow. Its name when not. */
export function focusRing(): { readonly name: string; readonly ring: boolean } | null {
  const focused = document.activeElement;
  if (focused === null || focused === document.body) return null;
  const style = getComputedStyle(focused);
  const outline = style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) > 0;
  const label = focused.getAttribute("aria-label") ?? focused.textContent;
  return {
    name: `${focused.tagName.toLowerCase()} "${label.trim().slice(0, 30)}"`,
    ring: outline || style.boxShadow !== "none",
  };
}

/** Every shown control that a keyboard can reach, by name (DS-16, the keyboard pass). */
export function reachableControls(): string[] {
  const selector =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
  return [...document.querySelectorAll(selector)]
    .filter((element) => element.checkVisibility({ visibilityProperty: true }))
    .filter((element) => element.closest("[inert], [aria-hidden='true']") === null)
    .filter(
      (element) => element.getBoundingClientRect().width > 1 || element.matches('a[href="#main"]'),
    )
    .filter((element) => !element.matches("input[type=radio]:not(:checked)"))
    .map((element) => {
      const label = element.getAttribute("aria-label") ?? element.textContent;
      return `${element.tagName.toLowerCase()} "${label.trim().slice(0, 30)}"`;
    });
}
