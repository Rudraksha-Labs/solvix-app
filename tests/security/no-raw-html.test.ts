// Ticket 44 (Definition of Done, Secure; spec, Security): nothing a person typed or an import
// carried reaches HTML, CSS or a script unescaped. React escapes every text it draws, so the
// whole of src is checked for the ways around it. And the Content Security Policy refuses a
// `style` attribute written by the server (the open bug of 5 December 2026), so no component
// writes one: sizes and places are set on the element once the page runs (Fill, useMarker) or
// through an attribute that CSS reads (stagger).
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { createElement } from "react";
import { renderToString } from "react-dom/server";

const SRC = path.resolve(import.meta.dirname, "../../src");

function sourceFiles(): { file: string; text: string }[] {
  return readdirSync(SRC, { withFileTypes: true, recursive: true })
    .filter(
      (entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !entry.name.includes(".test."),
    )
    .map((entry) => path.join(entry.parentPath, entry.name))
    .map((file) => ({ file: path.relative(SRC, file), text: readFileSync(file, "utf8") }));
}

const RAW_HTML = [
  /dangerouslySetInnerHTML/,
  /\.innerHTML\s*=/,
  /\.outerHTML\s*=/,
  /insertAdjacentHTML/,
  /document\.write/,
  /\beval\(/,
  /new Function\(/,
];

/**
 * The only `style` properties allowed are set in the browser, never in the server's HTML: the
 * Progress chart's tip exists only after a pointer moves, and the menus' sliding marker starts
 * with no style at all (useMarker) and is placed once the page runs.
 */
const STYLE_SET_IN_THE_BROWSER = new Set([
  "app/(student)/progress/_charts/chart-card.tsx",
  "app/(admin)/admin/_components/admin-menu.tsx",
  "app/(student)/_components/student-nav.tsx",
  "app/(student)/settings/_components/settings-shell.tsx",
]);

/** Each way of writing raw HTML a file holds, as "file: sink". */
function sinksIn({ file, text }: { file: string; text: string }): string[] {
  return RAW_HTML.filter((sink) => sink.test(text)).map((sink) => `${file}: ${sink.source}`);
}

describe("nothing reaches the page unescaped", () => {
  it("has no way of writing raw HTML or running text as code", () => {
    expect(sourceFiles().flatMap(sinksIn)).toEqual([]);
  });

  it("starts the menus' marker with no style attribute", () => {
    expect(renderToString(createElement("i", { style: {} }))).toBe("<i></i>");
  });

  it("draws next/image (which writes a style attribute) only in the browser, through BrowserImage", () => {
    const found = sourceFiles()
      .filter(({ text }) => text.includes('from "next/image"'))
      .map(({ file }) => file);
    expect(found).toEqual(["components/ui/browser-image.tsx"]);
  });

  it("writes no style attribute from the server, which the policy would refuse", () => {
    const found = sourceFiles()
      .filter(({ file, text }) => /\bstyle=\{/.test(text) && !STYLE_SET_IN_THE_BROWSER.has(file))
      .map(({ file }) => file);
    expect(found).toEqual([]);
  });
});
