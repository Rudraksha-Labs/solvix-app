import { checkTest } from "./check";
import { TITLE_MAX, type TestFile } from "./schema";

/**
 * An Express file split into its Express Mocks (decision 204): a Listening Express file of 2 to
 * 4 parts makes one Express Mock for each part, named from the file's one title ("ABC (Part 1)"…, decision 211),
 * holding only that part with its times and the one recording. Its questions keep their numbers
 * (decision 210): the recording says "questions 21 to 24", so part 3's Express Mock shows 21 to
 * 30, not 1 to 10. Every other file is one Test as it is. Each piece is checked again by
 * the format, so it is exactly what an import of that piece alone would keep; a piece the format
 * refuses is named with its problems, and nothing is made.
 */

export type ExpressSplit =
  | { readonly ok: true; readonly tests: readonly TestFile[] }
  | { readonly ok: false; readonly problems: readonly string[] };

function titled(title: string, place: number): string {
  const number = ` (Part ${String(place)})`;
  return `${title.slice(0, TITLE_MAX - number.length).trimEnd()}${number}`;
}

/** One Test for each Express Mock the file makes: itself, or one for each part. */
export function expressTests(test: TestFile): ExpressSplit {
  if (test.module !== "listening" || test.kind !== "express" || test.listening.parts.length < 2)
    return { ok: true, tests: [test] };
  const { parts, recording } = test.listening;
  const checked = parts.map((part, index) => {
    const piece = { ...test, title: titled(test.title, index + 1) };
    return checkTest({ ...piece, listening: { recording, parts: [part] } });
  });
  const problems = checked.flatMap((one, index) =>
    one.ok ? [] : one.problems.map((problem) => `Part ${String(index + 1)} alone: ${problem}`),
  );
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, tests: checked.flatMap((one) => (one.ok ? [one.test] : [])) };
}
