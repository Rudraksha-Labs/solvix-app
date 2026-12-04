import type { AskOutcome } from "./ask";
import type { ChecklistRequest } from "./checklist";
import type { ProviderProblem } from "./problems";

/**
 * The hand-run check of a real adapter (ticket 30; TRD, Testing: real providers; never in CI):
 * one small sample answer asked twice, to show the same answer gets the same checklist answers.
 * The sample is Solvix's own writing, made for this check.
 */
export const SAMPLE_CHECKLIST: ChecklistRequest = {
  task: "Some people think that public libraries are no longer needed because information is online. To what extent do you agree or disagree?",
  answer: [
    "Many people now search the internet for facts, so some say libraries have lost their purpose. I disagree, because libraries still give things the internet cannot.",
    "First, a library is a quiet place to study. Students who share small rooms at home can work there for hours without paying anything.",
    "Second, librarians help people judge what they read. Online, a false article can look as good as a true one, and many readers cannot tell them apart.",
    "In conclusion, information has moved online, but the need for a calm place and for trusted help has not, so libraries remain worth keeping.",
  ].join("\n\n"),
  questions: [
    { id: "tr-position", text: "Does the answer state a clear position on the question?" },
    { id: "tr-support", text: "Is each main idea supported with a reason or an example?" },
    {
      id: "cc-paragraphs",
      text: "Is the answer organised in paragraphs, each with one main idea?",
    },
    {
      id: "cc-conclusion",
      text: "Does the answer end with a conclusion that follows from the body?",
    },
    {
      id: "lr-range",
      text: "Does the answer use a range of words without repeating the same ones?",
    },
    { id: "gr-complex", text: "Does the answer use some complex sentences accurately?" },
  ],
  wentWrongFor: [],
};

export type CheckLine = {
  readonly id: string;
  readonly first: boolean | null;
  readonly second: boolean | null;
};

export type CheckResult =
  | { readonly ok: true; readonly same: boolean; readonly lines: readonly CheckLine[] }
  | { readonly ok: false; readonly problem: ProviderProblem };

/** Asks twice, one after the other, and sets the two replies side by side. */
export async function checkTwice(ask: () => Promise<AskOutcome>): Promise<CheckResult> {
  const first = await ask();
  if (!first.ok) return first;
  const second = await ask();
  if (!second.ok) return second;
  const lines = SAMPLE_CHECKLIST.questions.map(({ id }) => ({
    id,
    first: first.reply.answers[id] ?? null,
    second: second.reply.answers[id] ?? null,
  }));
  return { ok: true, same: lines.every((line) => line.first === line.second), lines };
}
