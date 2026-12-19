import { fireEvent, render, screen, within } from "@testing-library/react";

import type { WritingResult, WritingTaskResult } from "@/modules/results";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { WRITING_RESULT } from "../words";
import { WritingResultView } from "./writing-result";

// Ticket 27 (stories 120 and 127; prototype: Writing Result without Marking): what the Student
// wrote beside the Model Answer, on every Tier; an Express Mock shows only this, with the line
// that a short test cannot estimate a band, nothing locked and no Band Score.

function lessMotion(less: boolean): void {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({ matches: query.includes("reduce") ? less : false })),
  );
}

const task = (number: number, change: Partial<WritingTaskResult> = {}): WritingTaskResult => ({
  number,
  name: `Task ${String(number)}`,
  text: `The task ${String(number)} asks for this.`,
  minWords: number === 1 ? 150 : 250,
  answer: `My answer to task ${String(number)}.\n\nA second paragraph.`,
  words: 9,
  modelAnswer: `The Model Answer to task ${String(number)}.`,
  ...change,
});

const RESULT: WritingResult = {
  state: "submitted",
  attemptId: "6a2e1f3c-2f4e-4c55-9a1d-7d2e3f4a5b6c",
  testId: "7b2e1f3c-2f4e-4c55-9a1d-7d2e3f4a5b6c",
  title: "Academic Writing 1",
  module: "writing",
  kind: "module",
  trial: false,
  submittedAt: new Date("2026-12-10T07:00:00Z"),
  submittedBy: "student",
  secondsTaken: 55 * 60,
  tasks: [task(1), task(2, { answer: "", words: 0 })],
  marking: null,
  locked: { marking: false, detailed: false },
};

const EXPRESS: WritingResult = {
  ...RESULT,
  title: "Two rivers",
  kind: "express",
  secondsTaken: 8 * 60,
  tasks: [task(1, { name: null, minWords: 50, words: 40 })],
};

beforeEach(() => {
  lessMotion(true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a Writing Module Mock's Result, before Marking", () => {
  it("shows each task's words and both texts, with the Model Answer one tap away", () => {
    render(<WritingResultView result={RESULT} />);
    expect(screen.getByRole("heading", { level: 1, name: "Academic Writing 1" })).toBeVisible();
    expect(screen.getByText(WRITING_RESULT.moduleLine)).toBeInTheDocument();
    const first = screen.getByRole("region", { name: "Task 1" });
    const tabs = within(first).getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      WRITING_RESULT.yours,
      WRITING_RESULT.model,
    ]);
    expect(within(first).getByText("My answer to task 1.")).toBeVisible();
    expect(within(first).getByText("A second paragraph.")).toBeVisible();
    expect(within(first).getByText("9 words · 150 asked")).toBeInTheDocument();
    fireEvent.click(within(first).getByRole("tab", { name: WRITING_RESULT.model }));
    expect(within(first).getByText("The Model Answer to task 1.")).toBeVisible();
    expect(within(first).getByText(WRITING_RESULT.modelNote)).toBeVisible();
  });

  it("says when nothing was written for a task", () => {
    render(<WritingResultView result={RESULT} />);
    const second = screen.getByRole("region", { name: "Task 2" });
    expect(within(second).getByText(WRITING_RESULT.nothing)).toBeVisible();
  });

  it("shows no Band Score, no lock and nothing an AI wrote", () => {
    render(<WritingResultView result={RESULT} />);
    expect(screen.queryByText(/Band Score/)).not.toBeInTheDocument();
    expect(screen.queryByText(/comes with/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Tiers/ })).not.toBeInTheDocument();
  });

  it("says when the clock submitted it", () => {
    render(<WritingResultView result={{ ...RESULT, submittedBy: "clock" }} />);
    expect(screen.getByText(/The time ran out/)).toBeInTheDocument();
  });
});

describe("a Writing Express Mock's Result (story 120)", () => {
  it("shows the words, the line that a short test has no band, and the two texts", () => {
    render(<WritingResultView result={EXPRESS} />);
    expect(screen.getByText(WRITING_RESULT.expressLine)).toBeInTheDocument();
    const first = screen.getByText("A short test cannot estimate a Band Score.");
    expect([...(first.parentElement?.children ?? [])].map((line) => line.textContent)).toEqual([
      "A short test cannot estimate a Band Score.",
      "Take a Module Mock to see one.",
      "Open the Tests",
    ]);
    expect(screen.getByRole("link", { name: "Open the Tests" })).toHaveAttribute("href", "/tests");
    const card = screen.getByRole("region", { name: WRITING_RESULT.bothTitle });
    expect(within(card).getByText("40 words · 50 asked")).toBeInTheDocument();
    expect(screen.queryByText(/comes with/)).not.toBeInTheDocument();
  });
});

describe("what was written is shown as text", () => {
  it.each(HOSTILE_STRINGS)("shows %s as typed", (text) => {
    const { container } = render(
      <WritingResultView result={{ ...EXPRESS, tasks: [task(1, { answer: text })] }} />,
    );
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(container.querySelector("script, img[onerror], style")).toBeNull();
  });
});
