import { checkTest } from "./check";
import { TITLE_MAX, type TestFile } from "./schema";

/**
 * An Express file split into its Express Mocks (decision 204): a Listening Express file of 2 to
 * 4 parts makes one Express Mock for each part, named from the file's one title ("ABC #1"…),
 * holding only that part with its times and the one recording, its questions and their gaps
 * numbered again from 1. Every other file is one Test as it is. Each piece is checked again by
 * the format, so it is exactly what an import of that piece alone would keep; a piece the format
 * refuses is named with its problems, and nothing is made.
 */

type ListeningPart = Extract<TestFile, { module: "listening" }>["listening"]["parts"][number];
type Group = ListeningPart["groups"][number];

export type ExpressSplit =
  | { readonly ok: true; readonly tests: readonly TestFile[] }
  | { readonly ok: false; readonly problems: readonly string[] };

/** A gap {n} in a group's own text moved down by `by`; any other braces are left alone. */
function movedGaps(text: string, by: number): string {
  return text.replace(/\{(\d+)\}/g, (_whole, n: string) => `{${String(Number(n) - by)}}`);
}

/** A group with its question numbers, and the gaps in its text, table and steps, moved down; checked again by the caller. */
function renumberedGroup(group: Group, by: number): unknown {
  const move = (text: string): string => movedGaps(text, by);
  return {
    ...group,
    ...("text" in group && typeof group.text === "string" ? { text: move(group.text) } : {}),
    ...(group.type === "table_completion"
      ? {
          table: {
            head: group.table.head.map(move),
            rows: group.table.rows.map((r) => r.map(move)),
          },
        }
      : {}),
    ...(group.type === "flow_chart_completion" ? { steps: group.steps.map(move) } : {}),
    questions: group.questions.map((question) => ({ ...question, number: question.number - by })),
  };
}

function titled(title: string, place: number): string {
  const number = ` #${String(place)}`;
  return `${title.slice(0, TITLE_MAX - number.length).trimEnd()}${number}`;
}

/** One Test for each Express Mock the file makes: itself, or one for each part. */
export function expressTests(test: TestFile): ExpressSplit {
  if (test.module !== "listening" || test.kind !== "express" || test.listening.parts.length < 2)
    return { ok: true, tests: [test] };
  const { parts, recording } = test.listening;
  const checked = parts.map((part, index) => {
    const by = Math.min(...part.groups.flatMap((g) => g.questions.map((q) => q.number))) - 1;
    const groups = part.groups.map((group) => renumberedGroup(group, by));
    const piece = { ...test, title: titled(test.title, index + 1) };
    return checkTest({ ...piece, listening: { recording, parts: [{ ...part, groups }] } });
  });
  const problems = checked.flatMap((one, index) =>
    one.ok ? [] : one.problems.map((problem) => `Part ${String(index + 1)} alone: ${problem}`),
  );
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, tests: checked.flatMap((one) => (one.ok ? [one.test] : [])) };
}
