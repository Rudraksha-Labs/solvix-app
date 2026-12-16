import { act, fireEvent, render, screen, within } from "@testing-library/react";

import type { ReadingSheet, SheetGroup } from "@/modules/attempts";

import { TestFrame, type ShownAttempt } from "./test-frame";
import type { SaveAction, SubmitAction } from "./use-attempt";
import { limitWords, statesLimit } from "./words";

// Ticket 21 (stories 92, 93 and 272; prototype: Reading test, gap questions): Sentence
// Completion is typed into the gap inside the sentence; Summary or Note Completion into numbered
// gaps inside the text. A filled gap is answered in Solvix violet, never green or red, and the
// group's word limit is shown with its instruction.

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../actions", () => ({ saveMyAnswers: vi.fn(), submitMyAttempt: vi.fn() }));

const ATTEMPT_ID = "5b0e7f43-1d7c-4a8e-9d55-0c1e2f3a4b5c";
const NOW = Date.UTC(2026, 11, 10, 6, 0, 0);
const MINUTE = 60 * 1000;

const SENTENCES: SheetGroup = {
  type: "sentence_completion",
  instruction: "Complete the sentences. Choose NO MORE THAN TWO WORDS from the passage.",
  wordLimit: 2,
  text: null,
  headings: null,
  wordList: null,
  letters: null,
  lettersReusable: false,
  image: null,
  choose: 1,
  table: null,
  steps: null,
  questions: [
    {
      number: 1,
      numbers: [1],
      prompt: "Trams ran down the ____ of the street.",
      options: null,
      paragraph: null,
    },
    {
      number: 2,
      numbers: [2],
      prompt: "<i>Cyclists</i> kept to the ____",
      options: null,
      paragraph: null,
    },
  ],
};

const SUMMARY: SheetGroup = {
  type: "summary_completion",
  instruction: "Complete the notes below.",
  wordLimit: 1,
  text: "Growing {3} networks moved cyclists aside.\nStreets suited {4}, not <b>people</b>.",
  headings: null,
  wordList: null,
  letters: null,
  lettersReusable: false,
  image: null,
  choose: 1,
  table: null,
  steps: null,
  questions: [
    { number: 3, numbers: [3], prompt: null, options: null, paragraph: null },
    { number: 4, numbers: [4], prompt: null, options: null, paragraph: null },
  ],
};

const SHEET: ReadingSheet = {
  module: "reading",
  passages: [
    {
      title: "Streets for people",
      paragraphs: [{ letter: "A", text: "Trams once ran down the middle of every street." }],
      groups: [SENTENCES],
    },
    {
      title: "Engines",
      paragraphs: [{ letter: "A", text: "Engines changed the street." }],
      groups: [SUMMARY],
    },
  ],
};

const saved = { ok: true, data: { ok: true, deadline: NOW + 60 * MINUTE, now: NOW } } as const;

function show(answers: Readonly<Record<number, string>> = {}) {
  const save = vi.fn<SaveAction>(() => Promise.resolve(saved));
  const submit = vi.fn<SubmitAction>(() =>
    Promise.resolve({ ok: true, data: { ok: true, attemptId: ATTEMPT_ID } }),
  );
  const attempt: ShownAttempt = {
    attemptId: ATTEMPT_ID,
    title: "Streets",
    module: "reading",
    minutes: 60,
    deadline: NOW + 60 * MINUTE,
    now: NOW,
    answers,
    sheet: SHEET,
  };
  render(
    <TestFrame
      attempt={attempt}
      save={save}
      submit={submit}
      chooseTheme={() => Promise.resolve()}
    />,
  );
  return { save };
}

const gap = (number: number) =>
  screen.getByRole("textbox", { name: `Answer to question ${String(number)}` });
const square = (number: number) =>
  screen.getByRole("button", { name: (name) => name.startsWith(`Question ${String(number)},`) });

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  vi.useFakeTimers();
  window.localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Sentence Completion", () => {
  it("puts the gap inside the sentence, where the four underscores were", () => {
    show();
    const sentence = gap(1).closest("p");
    expect(sentence).toHaveTextContent(/^Question 1:\s*Trams ran down the\s*of the street\.$/);
    expect(sentence?.textContent).not.toContain("____");
    expect(screen.getByText(/<i>Cyclists<\/i> kept to the/)).toBeInTheDocument();
  });

  it("saves what the Student types, as typed, and marks the question answered", async () => {
    const { save } = show();
    fireEvent.change(gap(1), { target: { value: "  The Middle " } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(save).toHaveBeenCalledWith({
      attemptId: ATTEMPT_ID,
      answers: [{ number: 1, value: "  The Middle " }],
    });
    expect(gap(1)).toHaveValue("  The Middle ");
    expect(gap(1)).toHaveAttribute("data-has");
    expect(square(1)).toHaveAccessibleName("Question 1, answered");
  });

  it("counts a gap of spaces as not answered", () => {
    show();
    fireEvent.change(gap(2), { target: { value: "   " } });
    expect(gap(2)).not.toHaveAttribute("data-has");
    expect(square(2)).toHaveAccessibleName("Question 2, not answered");
  });

  it("is a plain text field for a phone keyboard, with no correcting and a length limit", () => {
    show();
    expect(gap(1)).toHaveAttribute("autocomplete", "off");
    expect(gap(1)).toHaveAttribute("autocapitalize", "off");
    expect(gap(1)).toHaveAttribute("autocorrect", "off");
    expect(gap(1)).toHaveAttribute("spellcheck", "false");
    expect(gap(1)).toHaveAttribute("maxlength", "200");
  });

  it("shows an answer already saved", () => {
    show({ 2: "side" });
    expect(gap(2)).toHaveValue("side");
    expect(gap(2)).toHaveAttribute("data-has");
  });

  it("keeps the instruction that states the word limit, with no second line", () => {
    show();
    const group = screen.getByRole("region", { name: "Questions 1 to 2: Sentence Completion" });
    expect(group).toHaveTextContent("Choose NO MORE THAN TWO WORDS from the passage.");
    expect(within(group).queryByText(limitWords(2))).toBeNull();
  });

  it("has a flag on each sentence", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Flag question 1 to come back to" }));
    expect(square(1)).toHaveAccessibleName("Question 1, not answered, flagged");
  });
});

describe("Summary or Note Completion", () => {
  function onSummary(answers: Readonly<Record<number, string>> = {}) {
    const shown = show(answers);
    fireEvent.click(screen.getByRole("tab", { name: "Passage 2" }));
    return shown;
  }

  it("puts numbered gaps inside the text, shown as typed, with its line breaks", () => {
    onSummary();
    const text = gap(3).closest("p");
    expect(text).toBe(gap(4).closest("p"));
    expect(text).toHaveTextContent("Growing");
    expect(text).toHaveTextContent("networks moved cyclists aside.");
    expect(text).toHaveTextContent("not <b>people</b>.");
    expect(text?.textContent).not.toMatch(/\{\d\}/);
    expect(text?.querySelectorAll("br")).toHaveLength(1);
    expect(gap(3)).toHaveAttribute("placeholder", "3");
  });

  it("saves each gap as its own question", async () => {
    const { save } = onSummary();
    fireEvent.change(gap(4), { target: { value: "engines" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(save).toHaveBeenCalledWith({
      attemptId: ATTEMPT_ID,
      answers: [{ number: 4, value: "engines" }],
    });
    expect(square(4)).toHaveAccessibleName("Question 4, answered");
    expect(square(3)).toHaveAccessibleName("Question 3, not answered");
  });

  it("shows the word limit when the instruction does not", () => {
    onSummary();
    const group = screen.getByRole("region", { name: "Questions 3 to 4: Summary Completion" });
    expect(group).toHaveTextContent("Complete the notes below.");
    expect(group).toHaveTextContent("One word at most for each answer.");
  });

  it("has a row of numbered flags, one for each gap", () => {
    onSummary();
    const flag = screen.getByRole("button", { name: "Flag question 4 to come back to" });
    expect(flag).toHaveTextContent("4");
    fireEvent.click(flag);
    expect(square(4)).toHaveAccessibleName("Question 4, not answered, flagged");
  });

  it("is reached from the strip, with the gap focused", () => {
    show();
    fireEvent.click(square(4));
    expect(screen.getByRole("tab", { name: "Passage 2" })).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(gap(4));
    expect(square(4)).toHaveAttribute("aria-current", "true");
  });

  it("follows the gap the Student is typing in", () => {
    onSummary();
    fireEvent.focus(gap(3));
    expect(square(3)).toHaveAttribute("aria-current", "true");
  });
});

describe("the word limit in words", () => {
  it.each([
    [1, "One word at most for each answer."],
    [2, "Two words at most for each answer."],
    [5, "Five words at most for each answer."],
  ])("says a limit of %i", (limit, words) => {
    expect(limitWords(limit)).toBe(words);
  });

  it.each([
    ["Choose NO MORE THAN TWO WORDS from the passage for each answer.", 2, true],
    ["Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.", 2, true],
    ["Choose ONE WORD ONLY from the passage for each answer.", 1, true],
    ["Write no more than 3 words.", 3, true],
    ["Choose NO MORE THAN TWO WORDS from the passage.", 3, false],
    ["Complete the notes below.", 1, false],
    ["Choose ONE WORD ONLY.", 2, false],
  ])("%j states a limit of %i: %s", (instruction, limit, states) => {
    expect(statesLimit(instruction, limit)).toBe(states);
  });
});
