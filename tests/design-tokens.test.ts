// Design system DS-1 and DS-2 (decision 126, story 266): every margin, padding and gap in a
// component is a --sp-* token, and no component writes a raw colour. Tokens live in globals.css
// only; components read them.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "src");

function filesUnder(folder: string, ending: string): string[] {
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(ending))
    .map((name) => path.join(folder, name));
}

const STYLE_FILES = filesUnder(SRC, ".module.css");
const COMPONENT_FILES = filesUnder(SRC, ".tsx").filter((file) => !file.endsWith(".test.tsx"));

type Declaration = { readonly file: string; readonly property: string; readonly value: string };

function declarationsIn(file: string): Declaration[] {
  const text = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  return [...text.matchAll(/([a-z-]+)\s*:\s*([^;{}]+);/g)].map((match) => ({
    file: path.relative(ROOT, file),
    property: match[1] ?? "",
    value: (match[2] ?? "").trim(),
  }));
}

const SPACING_START = ["margin", "padding", "gap", "row-gap", "column-gap"];

function isSpacing(property: string): boolean {
  return SPACING_START.some((start) => property === start || property.startsWith(`${start}-`));
}

/** A value is on the scale when every length in it is 0, auto or a variable (calc of tokens). */
function rawLengthIn(value: string): string | undefined {
  const withoutVariables = value.replace(/var\([^)]*\)/g, "");
  return /(-?\d*\.?\d+)(px|rem|em|vh|vw|%)/.exec(withoutVariables)?.[0];
}

describe("spacing is on one scale (DS-2)", () => {
  it("finds the component styles", () => {
    expect(STYLE_FILES.length).toBeGreaterThan(5);
  });

  it("uses --sp-* tokens for every margin, padding and gap", () => {
    const offending = STYLE_FILES.flatMap(declarationsIn)
      .filter((declaration) => isSpacing(declaration.property))
      .filter((declaration) => rawLengthIn(declaration.value) !== undefined)
      .map((declaration) => `${declaration.file}: ${declaration.property}: ${declaration.value}`);
    expect(offending).toEqual([]);
  });

  it("refuses a raw size, and accepts tokens, zero and calc of tokens", () => {
    expect(rawLengthIn("13px")).toBe("13px");
    expect(rawLengthIn("var(--sp-2) 1rem")).toBe("1rem");
    expect(rawLengthIn("0 auto")).toBeUndefined();
    expect(rawLengthIn("calc(var(--sp-1) + env(safe-area-inset-bottom))")).toBeUndefined();
    expect(rawLengthIn("calc(-1 * var(--sp-2))")).toBeUndefined();
  });
});

describe("colours come from tokens (DS-1)", () => {
  it("writes no raw colour in a component's styles", () => {
    const offending = STYLE_FILES.flatMap(declarationsIn)
      .filter((declaration) => /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i.test(declaration.value))
      .map((declaration) => `${declaration.file}: ${declaration.property}: ${declaration.value}`);
    expect(offending).toEqual([]);
  });

  it("uses no arbitrary Tailwind value in a component", () => {
    const offending = COMPONENT_FILES.filter((file) =>
      /className=["{`][^"]*\b[a-z-]+-\[[^\]]+\]/.test(readFileSync(file, "utf8")),
    ).map((file) => path.relative(ROOT, file));
    expect(offending).toEqual([]);
  });
});

/** Animations in a style file that use keyframes the file does not define. */
function foreignAnimations(file: string): string[] {
  const text = readFileSync(file, "utf8");
  const own = new Set([...text.matchAll(/@keyframes ([\w-]+)/g)].map((match) => match[1]));
  const used = [...text.matchAll(/animation(?:-name)?\s*:\s*([\w-]+)/g)].map(
    (match) => match[1] ?? "",
  );
  return used
    .filter((name) => name !== "none" && !own.has(name))
    .map((name) => `${path.relative(ROOT, file)}: ${name}`);
}

describe("movement in a component's styles (design system 11)", () => {
  it("animates only with keyframes of its own file: shared ones are global classes in globals.css", () => {
    expect(STYLE_FILES.flatMap(foreignAnimations)).toEqual([]);
  });
});
