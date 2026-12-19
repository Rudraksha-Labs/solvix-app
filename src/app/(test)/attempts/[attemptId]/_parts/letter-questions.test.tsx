import { act, fireEvent, render, screen, within } from "@testing-library/react";

import type { ReadingSheet, SheetGroup } from "@/modules/attempts";

import { TestFrame, type ShownAttempt } from "./test-frame";
import type { SaveAction, SubmitAction } from "./use-attempt";

// Ticket 07 (spec stories 50 to 58): Matching Information chooses a paragraph letter for each
// statement, with the way to the chosen paragraph beside it; Matching Features shows its list once
// and chooses an option's letter for each statement. A chosen letter is Solvix violet (data-has),
// never green or red. Where a letter may be used once only, other questions' menus say who has it.

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../actions", () => ({ saveMyAnswers: vi.fn(), submitMyAttempt: vi.fn() }));

const ATTEMPT_ID = "5b0e7f43-1d7c-4a8e-9d55-0c1e2f3a4b5c";
const NOW = Date.UTC(2026, 11, 10, 6, 0, 0);
const MINUTE = 60 * 1000;

const INFORMATION: SheetGroup = {
  type: "matching_information",
  instruction:
    "Which paragraph contains the following information? Write the correct letter, A to C.",
  wordLimit: null,
  text: null,
  headings: null,
  wordList: null,
  letters: ["A", "B", "C"].map((letter) => ({ id: letter, text: `Paragraph ${letter}` })),
  lettersReusable: true,
  image: null,
  choose: 1,
  table: null,
  steps: null,
  questions: [
    {
      number: 1,
      numbers: [1],
      prompt: "a request for <i>better</i> roads",
      options: null,
      paragraph: null,
    },
    {
      number: 2,
      numbers: [2],
      prompt: "where workers came to live",
      options: null,
      paragraph: null,
    },
  ],
};

const FEATURES: SheetGroup = {
  type: "matching_features",
  instruction: "Match each statement with the correct person, A, B or C.",
  wordLimit: null,
  text: null,
  headings: null,
  wordList: null,
  letters: [
    { id: "A", text: "Ana Ruiz" },
    { id: "B", text: "Ben Osei" },
    { id: "C", text: "Chen Li" },
  ],
  lettersReusable: false,
  image: null,
  choose: 1,
  table: null,
  steps: null,
  questions: [
    {
      number: 3,
      numbers: [3],
      prompt: "Bicycles were first a toy.",
      options: null,
      paragraph: null,
    },
    { number: 4, numbers: [4], prompt: "Roads were improved.", options: null, paragraph: null },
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
        { letter: "C", text: "Workers began to live further away." },
      ],
      groups: [INFORMATION, FEATURES],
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

const menu = (number: number) =>
  screen.getByRole("combobox", {
    name: (name) => name.replace(/:\s*/, ": ").startsWith(`Question ${String(number)}: `),
  });
const square = (number: number) =>
  screen.getByRole("button", { name: (name) => name.startsWith(`Question ${String(number)},`) });
const optionsOf = (number: number) =>
  within(menu(number))
    .getAllByRole("option")
    .map((option) => option.textContent);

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

describe("Matching Information", () => {
  it("gives each statement a menu of the passage's paragraph letters, nothing chosen", () => {
    show();
    screen.getByRole("region", { name: "Questions 1 to 2: Matching Information" });
    expect(menu(1)).toHaveValue("");
    expect(optionsOf(1)).toEqual(["Choose a letter", "Paragraph A", "Paragraph B", "Paragraph C"]);
    expect(screen.getByText("a request for <i>better</i> roads")).toBeInTheDocument();
  });

  it("saves the letter, marks it answered, and offers the way to that paragraph", async () => {
    const { save } = show();
    fireEvent.change(menu(1), { target: { value: "B" } });
    await settle();
    expect(save).toHaveBeenCalledWith({
      attemptId: ATTEMPT_ID,
      answers: [{ number: 1, value: "B" }],
    });
    expect(menu(1)).toHaveAttribute("data-has");
    expect(square(1)).toHaveAccessibleName("Question 1, answered");
    fireEvent.click(screen.getByRole("tab", { name: "Questions" }));
    fireEvent.click(screen.getByRole("button", { name: "Show paragraph B in the passage" }));
    const paragraph = screen.getByText("Cyclists asked councils for smooth roads.").closest("p");
    expect(paragraph).toHaveAttribute("data-found");
  });

  it("lets a reusable letter be chosen again, and clears", async () => {
    const { save } = show({ 1: "B" });
    expect(optionsOf(2)).toContain("Paragraph B");
    fireEvent.change(menu(1), { target: { value: "" } });
    await settle();
    expect(save).toHaveBeenLastCalledWith({
      attemptId: ATTEMPT_ID,
      answers: [{ number: 1, value: "" }],
    });
    expect(square(1)).toHaveAccessibleName("Question 1, not answered");
    expect(screen.queryByRole("button", { name: /^Show paragraph/ })).toBeNull();
  });
});

describe("Matching Features", () => {
  it("shows the list of options once, as typed", () => {
    show();
    const group = screen.getByRole("region", { name: "Questions 3 to 4: Matching Features" });
    const list = within(group).getByRole("list", { name: "List of options" });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["A Ana Ruiz", "B Ben Osei", "C Chen Li"]);
    expect(screen.getAllByRole("list", { name: "List of options" })).toHaveLength(1);
  });

  it("offers each option's letter and saves it, with no way to a paragraph", async () => {
    const { save } = show();
    expect(optionsOf(3)).toEqual(["Choose a letter", "A. Ana Ruiz", "B. Ben Osei", "C. Chen Li"]);
    fireEvent.change(menu(3), { target: { value: "C" } });
    await settle();
    expect(save).toHaveBeenCalledWith({
      attemptId: ATTEMPT_ID,
      answers: [{ number: 3, value: "C" }],
    });
    expect(screen.queryByRole("button", { name: /^Show paragraph/ })).toBeNull();
  });

  it("says which question has a letter that may be used once only", () => {
    show({ 3: "A" });
    expect(optionsOf(4)).toContain("A. Ana Ruiz (used for Question 3)");
    expect(optionsOf(3)).toContain("A. Ana Ruiz");
  });

  it("moves a letter that may be used once only, and says so", async () => {
    const { save } = show({ 3: "A" });
    fireEvent.change(menu(4), { target: { value: "A" } });
    await settle();
    const sent = save.mock.lastCall?.[0].answers ?? [];
    expect([...sent].sort((a, b) => a.number - b.number)).toEqual([
      { number: 3, value: "" },
      { number: 4, value: "A" },
    ]);
    expect(menu(3)).toHaveValue("");
    expect(screen.getByText("Letter A moved here from Question 3.")).toHaveAttribute(
      "role",
      "status",
    );
  });

  it("has a flag on each statement", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Flag question 4 to come back to" }));
    expect(square(4)).toHaveAccessibleName("Question 4, not answered, flagged");
  });
});
