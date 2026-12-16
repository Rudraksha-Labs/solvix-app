import { act, fireEvent, render, screen, within } from "@testing-library/react";

import type { ReadingSheet, SheetGroup } from "@/modules/attempts";

import { TestFrame, type ShownAttempt } from "./test-frame";
import type { SaveAction, SubmitAction } from "./use-attempt";

// Ticket 08 (spec stories 59 to 62): a Short Answer question shows its question and a box of its
// own; the word limit is with the instruction or on its own line; an answer over the limit is
// said in words under the box, without stopping the Student. Filled, the box is violet (data-has).

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../actions", () => ({ saveMyAnswers: vi.fn(), submitMyAttempt: vi.fn() }));

const ATTEMPT_ID = "5b0e7f43-1d7c-4a8e-9d55-0c1e2f3a4b5c";
const NOW = Date.UTC(2026, 11, 10, 6, 0, 0);
const MINUTE = 60 * 1000;

const SHORT: SheetGroup = {
  type: "short_answer",
  instruction: "Answer the questions. Write NO MORE THAN TWO WORDS for each answer.",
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
      prompt: "What did cyclists ask councils for?",
      options: null,
      paragraph: null,
    },
    {
      number: 2,
      numbers: [2],
      prompt: "Who first owned <b>bicycles</b>?",
      options: null,
      paragraph: null,
    },
  ],
};

const UNSTATED: SheetGroup = {
  ...SHORT,
  instruction: "Answer the questions using words from the passage.",
  questions: [
    { number: 3, numbers: [3], prompt: "Where did workers move?", options: null, paragraph: null },
  ],
};

const SHEET: ReadingSheet = {
  module: "reading",
  passages: [
    {
      title: "The bicycle",
      paragraphs: [
        { letter: "A", text: "At first the bicycle was a toy for the wealthy." },
        { letter: "B", text: "Cyclists asked councils for smooth roads." },
      ],
      groups: [SHORT, UNSTATED],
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
    title: "The bicycle",
    module: "reading",
    minutes: 20,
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

const box = (number: number) =>
  screen.getByRole("textbox", { name: `Answer to question ${String(number)}` });
const square = (number: number) =>
  screen.getByRole("button", { name: (name) => name.startsWith(`Question ${String(number)},`) });

async function settle() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(400);
  });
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

describe("Short Answer", () => {
  it("shows each question as typed, with an empty box under it", () => {
    show();
    const group = screen.getByRole("region", { name: "Questions 1 to 2: Short Answer" });
    expect(within(group).getByText("Who first owned <b>bicycles</b>?")).toBeInTheDocument();
    expect(box(1)).toHaveValue("");
    expect(box(1)).toHaveAttribute("data-wide");
  });

  it("states the word limit on its own line only where the instruction does not", () => {
    show();
    const stated = screen.getByRole("region", { name: "Questions 1 to 2: Short Answer" });
    expect(within(stated).queryByText("Two words at most for each answer.")).toBeNull();
    const unstated = screen.getByRole("region", { name: "Question 3: Short Answer" });
    expect(within(unstated).getByText("Two words at most for each answer.")).toBeInTheDocument();
  });

  it("saves the answer as typed and marks the question answered, in violet", async () => {
    const { save } = show();
    fireEvent.change(box(1), { target: { value: "Smooth roads" } });
    await settle();
    expect(save).toHaveBeenCalledWith({
      attemptId: ATTEMPT_ID,
      answers: [{ number: 1, value: "Smooth roads" }],
    });
    expect(box(1)).toHaveAttribute("data-has");
    expect(square(1)).toHaveAccessibleName("Question 1, answered");
  });

  it("says, without stopping, when an answer has more words than the limit", async () => {
    const { save } = show();
    fireEvent.change(box(1), { target: { value: "very smooth new roads" } });
    await settle();
    expect(
      screen.getByText(
        "This answer has 4 words; the limit is two. Over the limit, it is marked wrong.",
      ),
    ).toHaveAttribute("role", "status");
    expect(save).toHaveBeenCalledWith({
      attemptId: ATTEMPT_ID,
      answers: [{ number: 1, value: "very smooth new roads" }],
    });
    fireEvent.change(box(1), { target: { value: "smooth roads" } });
    expect(screen.queryByText(/the limit is two/)).toBeNull();
  });
});
