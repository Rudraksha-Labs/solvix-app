import { notesOn } from "./notes";
import { problemsOf } from "./problems";
import { testFileSchema, type TestFile } from "./schema";

/**
 * Checking a `test.json` (README sections 4 to 13): its bytes as UTF-8 JSON, then the schema.
 * A refused Test has every problem listed at once; an accepted one has its notes.
 */

export type TestCheck =
  | { readonly ok: true; readonly test: TestFile; readonly notes: readonly string[] }
  | { readonly ok: false; readonly problems: readonly string[] };

/** A Test already read from JSON, checked against the format. */
export function checkTest(raw: unknown): TestCheck {
  const parsed = testFileSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, problems: problemsOf(raw, parsed.error) };
  return { ok: true, test: parsed.data, notes: notesOn(parsed.data) };
}

function lineAndColumn(text: string, position: number): string {
  const before = text.slice(0, position).split("\n");
  return `line ${String(before.length)}, column ${String((before.at(-1)?.length ?? 0) + 1)}`;
}

/** The JSON parser's complaint, with the line and column of the mistake where it says. */
function jsonProblem(text: string, error: unknown): string {
  const words = error instanceof Error ? error.message : "it could not be read";
  const position = /position (\d+)/.exec(words)?.[1];
  const reason = words
    .replace(/, ".*" is not valid JSON$/s, "")
    .replace(/\s*(in JSON )?at position \d+.*$/s, "");
  return position === undefined
    ? `this is not valid JSON: ${reason}`
    : `this is not valid JSON: ${reason} at ${lineAndColumn(text, Number(position))}`;
}

type Read =
  { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly problem: string };

/** The bytes of a `test.json` as JSON: UTF-8 text, then valid JSON. */
export function readTestJson(bytes: Uint8Array): Read {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return { ok: false, problem: "test.json must be saved as UTF-8 text" };
  }
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (error) {
    return { ok: false, problem: jsonProblem(text, error) };
  }
}

/** A `test.json` from its bytes: read, then checked. */
export function checkTestJson(bytes: Uint8Array): TestCheck {
  const read = readTestJson(bytes);
  return read.ok ? checkTest(read.value) : { ok: false, problems: [read.problem] };
}
