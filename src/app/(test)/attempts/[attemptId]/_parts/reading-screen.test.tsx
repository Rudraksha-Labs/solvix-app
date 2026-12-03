import { act, fireEvent, render, screen, within } from "@testing-library/react";

import type { ReadingSheet, SheetGroup } from "@/modules/attempts";

import { TestFrame, type ShownAttempt } from "./test-frame";
import type { SaveAction, SubmitAction } from "./use-attempt";

// Ticket 20 (stories 84, 86 to 91, 95 and 272; prototype: Reading test): the Reading screen.
// The passage and its questions as two panes with a switch on a phone; a Module Mock's passages
// chosen above them; highlights that survive a reload; the numbered strip with flags; True /
// False / Not Given and Yes / No / Not Given answered with three choices.

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../actions", () => ({ saveMyAnswers: vi.fn(), submitMyAttempt: vi.fn() }));

const ATTEMPT_ID = "5b0e7f43-1d7c-4a8e-9d55-0c1e2f3a4b5c";
const NOW = Date.UTC(2026, 11, 10, 6, 0, 0);
const MINUTE = 60 * 1000;

function group(type: SheetGroup["type"], numbers: readonly number[]): SheetGroup {
  return {
    type,
    instruction: `Instruction for ${type}`,
    wordLimit: null,
    text: null,
    headings: null,
    wordList: null,
    questions: numbers.map((number) => ({
      number,
      prompt: `Statement ${String(number)}`,
      options:
        type === "multiple_choice"
          ? [
              { id: "A", text: "Early" },
              { id: "B", text: "Late" },
            ]
          : null,
    })),
  };
}

const SHEET: ReadingSheet = {
  module: "reading",
  passages: [
    {
      title: "After dark",
      paragraphs: [
        { letter: "A", text: "Night markets open late in many towns." },
        { letter: "B", text: "Most stalls sell food." },
      ],
      groups: [group("multiple_choice", [1]), group("true_false_not_given", [2, 3])],
    },
    {
      title: "River trade",
      paragraphs: [{ letter: "A", text: "Boats carried salt upstream." }],
      groups: [group("yes_no_not_given", [4]), group("sentence_completion", [5])],
    },
  ],
};

const ATTEMPT: ShownAttempt = {
  attemptId: ATTEMPT_ID,
  title: "Markets and rivers",
  module: "reading",
  minutes: 60,
  deadline: NOW + 60 * MINUTE,
  now: NOW,
  answers: {},
  sheet: SHEET,
};

const saved = { ok: true, data: { ok: true, deadline: NOW + 60 * MINUTE, now: NOW } } as const;

function show() {
  const save = vi.fn<SaveAction>(() => Promise.resolve(saved));
  const submit = vi.fn<SubmitAction>(() =>
    Promise.resolve({ ok: true, data: { ok: true, attemptId: ATTEMPT_ID } }),
  );
  const shown = render(
    <TestFrame
      attempt={ATTEMPT}
      save={save}
      submit={submit}
      chooseTheme={() => Promise.resolve()}
    />,
  );
  return { save, unmount: shown.unmount };
}

const pane = (name: "Passage" | "Questions") => screen.getByRole("region", { name });
const square = (number: number) =>
  screen.getByRole("button", { name: (name) => name.startsWith(`Question ${String(number)},`) });

/** Select some words of a paragraph, as a Student would with the pointer. */
function selectWords(text: string, from: number, to: number): void {
  const node = screen.getByText(text).firstChild;
  if (node === null) throw new Error("no text");
  const range = document.createRange();
  range.setStart(node, from);
  range.setEnd(node, to);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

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

describe("the passage and the questions", () => {
  it("shows the passage and its questions as two panes, the passage first on a phone", () => {
    show();
    expect(within(pane("Passage")).getByRole("heading", { name: "After dark" })).toBeVisible();
    expect(within(pane("Questions")).getByText("Statement 2")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Passage" })).toHaveAttribute("aria-selected", "true");
    expect(pane("Passage")).toHaveAttribute("data-on");
    expect(pane("Questions")).not.toHaveAttribute("data-on");
  });

  it("switches between them with one tap, keeping both in place", () => {
    show();
    const passage = pane("Passage");
    fireEvent.click(screen.getByRole("tab", { name: "Questions" }));
    expect(pane("Questions")).toHaveAttribute("data-on");
    expect(pane("Passage")).toBe(passage);
    fireEvent.click(screen.getByRole("tab", { name: "Passage" }));
    expect(pane("Passage")).toHaveAttribute("data-on");
  });

  it("has no text size buttons (decision 76)", () => {
    show();
    expect(screen.queryByRole("button", { name: /size|larger|smaller|A\+|A−/i })).toBeNull();
  });

  it("groups the questions under their heading and instruction", () => {
    show();
    const tfng = screen.getByRole("region", {
      name: "Questions 2 to 3: True / False / Not Given",
    });
    expect(tfng).toHaveTextContent("Instruction for true_false_not_given");
  });

  it("moves between a Module Mock's passages", () => {
    show();
    expect(screen.getByRole("tab", { name: "Passage 1" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: "Passage 2" }));
    expect(screen.getByRole("article", { name: "Passage 2" })).toHaveTextContent("River trade");
    expect(within(pane("Questions")).getByText("Statement 4")).toBeInTheDocument();
    expect(within(pane("Questions")).queryByText("Statement 2")).toBeNull();
  });

  it("says where a Question Type is not on this screen yet", () => {
    show();
    fireEvent.click(screen.getByRole("tab", { name: "Passage 2" }));
    expect(
      screen.getByText("These questions are not shown on this screen yet."),
    ).toBeInTheDocument();
  });
});

describe("answering", () => {
  it("answers True / False / Not Given with three choices and saves the format's value", async () => {
    const { save } = show();
    const question = screen.getByRole("radiogroup", { name: /Statement 2/ });
    fireEvent.click(within(question).getByRole("radio", { name: "Not given" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(save).toHaveBeenCalledWith({
      attemptId: ATTEMPT_ID,
      answers: [{ number: 2, value: "NOT GIVEN" }],
    });
    expect(square(2)).toHaveAccessibleName("Question 2, answered");
  });

  it("answers Yes / No / Not Given in the second passage", () => {
    show();
    fireEvent.click(screen.getByRole("tab", { name: "Passage 2" }));
    const question = screen.getByRole("radiogroup", { name: /Statement 4/ });
    expect(
      within(question)
        .getAllByRole("radio")
        .map((radio) => radio.closest("label")?.textContent),
    ).toEqual(["Yes", "No", "Not given"]);
  });
});

describe("the question strip and flags", () => {
  it("goes to a question in another passage, showing the questions pane", () => {
    show();
    fireEvent.click(square(4));
    expect(screen.getByRole("tab", { name: "Passage 2" })).toHaveAttribute("aria-selected", "true");
    expect(pane("Questions")).toHaveAttribute("data-on");
    expect(square(4)).toHaveAttribute("aria-current", "true");
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Yes" }));
  });

  it("follows the question the Student is on", () => {
    show();
    fireEvent.focus(screen.getAllByRole("radio", { name: "False" })[1] ?? document.body);
    expect(square(3)).toHaveAttribute("aria-current", "true");
    fireEvent.click(screen.getByRole("button", { name: "Next question" }));
    expect(square(4)).toHaveAttribute("aria-current", "true");
  });

  it("flags a question, shows it on the strip, keeps it after a reload and lists it on Submit", () => {
    const first = show();
    fireEvent.click(screen.getByRole("button", { name: "Flag question 2 to come back to" }));
    expect(square(2)).toHaveAccessibleName("Question 2, not answered, flagged");
    first.unmount();
    show();
    expect(screen.getByRole("button", { name: "Flag question 2 to come back to" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(screen.getByRole("dialog", { name: "Submit your answers?" })).toHaveTextContent(
      "Still flagged: 2.",
    );
  });

  it("takes a flag away when it is pressed again", () => {
    show();
    const flag = screen.getByRole("button", { name: "Flag question 1 to come back to" });
    fireEvent.click(flag);
    fireEvent.click(flag);
    expect(square(1)).toHaveAccessibleName("Question 1, not answered");
  });
});

describe("highlighting", () => {
  it("is off until Highlight is pressed, and says how to use it", () => {
    show();
    const tool = screen.getByRole("button", { name: "Highlight" });
    expect(tool).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(tool);
    expect(tool).toHaveAttribute("aria-pressed", "true");
    expect(pane("Passage")).toHaveTextContent("Highlight is on: select words in the passage");
  });

  it("does not mark selected words while Highlight is off", () => {
    show();
    selectWords("Night markets open late in many towns.", 6, 13);
    fireEvent.pointerUp(pane("Passage"));
    expect(document.querySelector("mark")).toBeNull();
  });

  it("marks the selected words, keeps them after a reload, and removes one when pressed", () => {
    const first = show();
    fireEvent.click(screen.getByRole("button", { name: "Highlight" }));
    selectWords("Night markets open late in many towns.", 6, 13);
    fireEvent.pointerUp(pane("Passage"));
    expect(document.querySelector("mark")).toHaveTextContent(/^markets$/);
    first.unmount();
    show();
    const mark = document.querySelector("mark");
    expect(mark).toHaveTextContent(/^markets$/);
    fireEvent.click(mark ?? document.body);
    expect(document.querySelector("mark")).toBeNull();
  });

  it("marks words already selected when Highlight is turned on, back on the passage", () => {
    show();
    fireEvent.click(screen.getByRole("tab", { name: "Questions" }));
    selectWords("Most stalls sell food.", 0, 4);
    fireEvent.click(screen.getByRole("button", { name: "Highlight" }));
    expect(document.querySelector("mark")).toHaveTextContent(/^Most$/);
    expect(pane("Passage")).toHaveAttribute("data-on");
  });
});
