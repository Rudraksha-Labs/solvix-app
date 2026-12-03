/**
 * On a phone, the field being typed into stays in view (ticket 21): when the keyboard comes up
 * the visible screen gets shorter, so once it has, the field is brought back into view inside
 * its pane, at once and not smoothly (nothing moves in a test, 11.4). Where the browser cannot
 * say when the keyboard is up, its own scrolling to the field is left alone.
 */

const KEYBOARD_WAIT_MS = 800;

/** Some browsers (and jsdom) have no visualViewport at all, whatever the types say. */
function shownViewport(): VisualViewport | null {
  const found: unknown = window.visualViewport;
  return found instanceof EventTarget && "height" in found ? window.visualViewport : null;
}

export function keepInView(field: HTMLElement): void {
  const viewport = shownViewport();
  if (viewport === null) return;
  const done = (): void => {
    window.clearTimeout(timer);
    viewport.removeEventListener("resize", bring);
  };
  const bring = (): void => {
    done();
    field.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  const timer = window.setTimeout(done, KEYBOARD_WAIT_MS);
  viewport.addEventListener("resize", bring);
}
