import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";

import { TABLE_LABEL, WORD_BOX } from "@/components/test/gaps";
import { gapLabel } from "@/components/test/gap-field";
import type { SheetGroup } from "@/modules/attempts";

import { QuestionGroups } from "./question-groups";

// Tickets 05 to 08 (decision 204): the Question Types brought forward. "Choose two" picks two
// boxes saved under its two numbers; a word list shows once and its gaps are menus; a table and a
// flow chart hold their gaps; a map shows its picture above a letter for each place.

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const BLANK: Omit<SheetGroup, "type" | "instruction" | "questions"> = {
  wordLimit: null,
  text: null,
  headings: null,
  wordList: null,
  letters: null,
  lettersReusable: false,
  image: null,
  choose: 1,
  table: null,
  steps: null,
};

const OPTIONS = ["A", "B", "C", "D", "E"].map((id) => ({ id, text: `Option ${id}` }));

const CHOOSE: SheetGroup = {
  ...BLANK,
  type: "multiple_choice",
  instruction: "Choose TWO letters, A to E.",
  choose: 2,
  questions: [
    {
      number: 21,
      numbers: [21, 22],
      prompt: "Which TWO are true?",
      options: OPTIONS,
      paragraph: null,
    },
  ],
};

const gap = (number: number) => ({
  number,
  numbers: [number],
  prompt: null,
  options: null,
  paragraph: null,
});

const WORDS: SheetGroup = {
  ...BLANK,
  type: "summary_completion",
  instruction: "Complete the summary using the list of words, A to F.",
  text: "The hall opens at {5} and closes at {6}.",
  wordList: ["A", "B", "C", "D", "E", "F"].map((id) => ({ id, text: `word ${id}` })),
  questions: [gap(5), gap(6)],
};

const TABLE: SheetGroup = {
  ...BLANK,
  type: "table_completion",
  instruction: "Complete the table.",
  wordLimit: 1,
  table: {
    head: ["Room", "Use"],
    rows: [
      ["Hall", "{7}"],
      ["{8}", "Reading"],
    ],
  },
  questions: [gap(7), gap(8)],
};

const STEPS: SheetGroup = {
  ...BLANK,
  type: "flow_chart_completion",
  instruction: "Complete the flow chart.",
  wordLimit: 2,
  steps: ["Fill in the {9}", "Show it at the desk", "Collect your {10}"],
  questions: [gap(9), gap(10)],
};

const MAP: SheetGroup = {
  ...BLANK,
  type: "map_labelling",
  instruction: "Label the map. Choose the correct letter, A to E.",
  image: "/f/map.png",
  letters: ["A", "B", "C", "D", "E"].map((id) => ({ id, text: id })),
  lettersReusable: false,
  questions: [
    { number: 11, numbers: [11], prompt: "Café", options: null, paragraph: null },
    { number: 12, numbers: [12], prompt: "Car park", options: null, paragraph: null },
  ],
};

let saved: Record<number, string>;

function Answering({ groups }: Readonly<{ groups: readonly SheetGroup[] }>): ReactNode {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  return (
    <QuestionGroups
      groups={groups}
      answers={answers}
      onAnswer={(number, value) => {
        saved = { ...saved, [number]: value };
        setAnswers((now) => ({ ...now, [number]: value }));
      }}
      flagged={new Set()}
      onFlag={() => undefined}
      findParagraph={() => undefined}
    />
  );
}

beforeEach(() => {
  saved = {};
});

describe("choose two (ticket 05)", () => {
  it("picks exactly two, says how many, and saves them under both numbers in order", () => {
    render(<Answering groups={[CHOOSE]} />);
    expect(screen.getByRole("heading", { name: /Questions 21 to 22/ })).toBeInTheDocument();
    expect(screen.getByText("0 of two picked")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: /Option D/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Option B/ }));
    expect(screen.getByText("2 of two picked")).toBeInTheDocument();
    expect(saved).toEqual({ 21: "B", 22: "D" });
    expect(screen.getByRole("checkbox", { name: /Option A/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /Option B/ }));
    expect(saved).toEqual({ 21: "D", 22: "" });
    expect(screen.getByRole("checkbox", { name: /Option A/ })).toBeEnabled();
  });
});

describe("a word list (ticket 06)", () => {
  it("shows the words once, and each gap chooses a letter from them, by keyboard too", () => {
    render(<Answering groups={[WORDS]} />);
    const box = screen.getByRole("list", { name: WORD_BOX });
    expect(within(box).getAllByRole("listitem")).toHaveLength(6);
    const menu = screen.getByRole("combobox", { name: gapLabel(5) });
    fireEvent.change(menu, { target: { value: "C" } });
    expect(saved).toEqual({ 5: "C" });
    expect(within(menu).getByRole("option", { name: "C. word C" })).toBeInTheDocument();
  });
});

describe("a table and a flow chart (ticket 07)", () => {
  it("holds the table's gaps in its cells, inside a frame of its own", () => {
    render(<Answering groups={[TABLE]} />);
    const frame = screen.getByRole("region", { name: TABLE_LABEL });
    expect(within(frame).getByRole("columnheader", { name: "Room" })).toBeInTheDocument();
    fireEvent.change(within(frame).getByRole("textbox", { name: gapLabel(8) }), {
      target: { value: "Library" },
    });
    expect(saved).toEqual({ 8: "Library" });
  });

  it("shows the flow chart's steps in order, each with its gaps", () => {
    render(<Answering groups={[STEPS]} />);
    const steps = screen.getAllByRole("listitem");
    expect(steps.map((step) => step.textContent)).toEqual([
      "Fill in the ",
      "Show it at the desk",
      "Collect your ",
    ]);
    fireEvent.change(screen.getByRole("textbox", { name: gapLabel(10) }), {
      target: { value: "card" },
    });
    expect(saved).toEqual({ 10: "card" });
  });
});

describe("a map (ticket 08)", () => {
  it("shows the map, then a letter for each place, the letters plain", () => {
    render(<Answering groups={[MAP]} />);
    expect(screen.getByRole("img", { name: MAP.instruction })).toBeInTheDocument();
    const menu = screen.getByRole("combobox", { name: /Café/ });
    expect(within(menu).getByRole("option", { name: "B" })).toBeInTheDocument();
    fireEvent.change(menu, { target: { value: "B" } });
    expect(saved).toEqual({ 11: "B" });
  });
});
