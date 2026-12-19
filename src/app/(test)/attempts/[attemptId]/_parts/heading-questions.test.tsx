import { act, fireEvent, render, screen, within } from "@testing-library/react";

import type { ReadingSheet, SheetGroup } from "@/modules/attempts";

import { TestFrame, type ShownAttempt } from "./test-frame";
import type { SaveAction, SubmitAction } from "./use-attempt";

// Ticket 22 (stories 94 and 272; prototype: Reading test, matching headings): a heading is chosen
// for each paragraph from a list with more headings than paragraphs. Headings already used are
// struck through with the paragraph they went to, and can be chosen again, which moves them. A
// chosen heading is Solvix violet, never green or red. Each question can show its paragraph.

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../actions", () => ({ saveMyAnswers: vi.fn(), submitMyAttempt: vi.fn() }));

const ATTEMPT_ID = "5b0e7f43-1d7c-4a8e-9d55-0c1e2f3a4b5c";
const NOW = Date.UTC(2026, 11, 10, 6, 0, 0);
const MINUTE = 60 * 1000;

const HEADINGS: SheetGroup = {
  type: "matching_headings",
  instruction: "Choose the correct heading for each paragraph from the list of headings.",
  wordLimit: null,
  text: null,
  headings: [
    { id: "i", text: "A short period of success" },
    { id: "ii", text: "Roads improved for a <b>new</b> kind of traveller" },
    { id: "iii", text: "From luxury to everyday transport" },
    { id: "iv", text: "Homes move further from work" },
  ],
  wordList: null,
  letters: null,
  lettersReusable: false,
  image: null,
  choose: 1,
  table: null,
  steps: null,
  questions: ["A", "B", "C"].map((letter, index) => ({
    number: index + 1,
    numbers: [index + 1],
    prompt: `Paragraph ${letter}`,
    options: null,
    paragraph: letter,
  })),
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
      groups: [HEADINGS],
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
    name: (name) => name.replace(/:\s*/, ": ").startsWith(`Question ${String(number)}: Paragraph`),
  });
const square = (number: number) =>
  screen.getByRole("button", { name: (name) => name.startsWith(`Question ${String(number)},`) });
const list = () => screen.getByRole("list", { name: "List of headings" });
const item = (text: string) =>
  within(list())
    .getAllByRole("listitem")
    .find((one) => one.textContent.includes(text));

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

describe("the list of headings", () => {
  it("is shown with the group, each heading with its number, as typed", () => {
    show();
    const group = screen.getByRole("region", { name: "Questions 1 to 3: Matching Headings" });
    expect(within(group).getByRole("list", { name: "List of headings" })).toBe(list());
    expect(within(list()).getAllByRole("listitem")).toHaveLength(4);
    expect(item("A short period")).toHaveTextContent("i A short period of success");
    expect(item("Roads")).toHaveTextContent("Roads improved for a <b>new</b> kind of traveller");
  });

  it("gives each paragraph a menu of every heading, with nothing chosen at first", () => {
    show();
    for (const number of [1, 2, 3]) expect(menu(number)).toHaveValue("");
    const options = within(menu(1)).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "Choose a heading",
      "i. A short period of success",
      "ii. Roads improved for a <b>new</b> kind of traveller",
      "iii. From luxury to everyday transport",
      "iv. Homes move further from work",
    ]);
  });
});

describe("choosing a heading", () => {
  it("saves the heading's id and marks the question answered", async () => {
    const { save } = show();
    fireEvent.change(menu(1), { target: { value: "iii" } });
    await settle();
    expect(save).toHaveBeenCalledWith({
      attemptId: ATTEMPT_ID,
      answers: [{ number: 1, value: "iii" }],
    });
    expect(menu(1)).toHaveValue("iii");
    expect(menu(1)).toHaveAttribute("data-has");
    expect(square(1)).toHaveAccessibleName("Question 1, answered");
  });

  it("changes the heading", async () => {
    const { save } = show({ 1: "iii" });
    fireEvent.change(menu(1), { target: { value: "i" } });
    await settle();
    expect(save).toHaveBeenLastCalledWith({
      attemptId: ATTEMPT_ID,
      answers: [{ number: 1, value: "i" }],
    });
    expect(item("From luxury")).not.toHaveAttribute("data-used");
    expect(item("A short period")).toHaveAttribute("data-used");
  });

  it("clears the heading", async () => {
    const { save } = show({ 1: "iii" });
    fireEvent.change(menu(1), { target: { value: "" } });
    await settle();
    expect(save).toHaveBeenLastCalledWith({
      attemptId: ATTEMPT_ID,
      answers: [{ number: 1, value: "" }],
    });
    expect(menu(1)).not.toHaveAttribute("data-has");
    expect(square(1)).toHaveAccessibleName("Question 1, not answered");
    expect(item("From luxury")).not.toHaveAttribute("data-used");
  });

  it("shows a heading already saved", () => {
    show({ 2: "ii" });
    expect(menu(2)).toHaveValue("ii");
    expect(menu(2)).toHaveAttribute("data-has");
  });
});

describe("headings already used", () => {
  it("are marked in the list with the paragraph they went to", () => {
    show({ 2: "iii" });
    expect(item("From luxury")).toHaveAttribute("data-used");
    expect(item("From luxury")).toHaveTextContent("Paragraph B");
    expect(item("A short period")).not.toHaveAttribute("data-used");
    expect(item("A short period")).not.toHaveTextContent("Paragraph");
  });

  it("are marked in the other paragraphs' menus, not in their own", () => {
    show({ 2: "iii" });
    expect(within(menu(1)).getByRole("option", { name: /^iii\./ })).toHaveTextContent(
      "iii. From luxury to everyday transport (used for paragraph B)",
    );
    expect(within(menu(2)).getByRole("option", { name: /^iii\./ })).toHaveTextContent(
      /^iii\. From luxury to everyday transport$/,
    );
  });

  it("can be chosen again, moving the heading and saying so", async () => {
    const { save } = show({ 2: "iii" });
    fireEvent.change(menu(3), { target: { value: "iii" } });
    await settle();
    const sent = save.mock.lastCall?.[0].answers ?? [];
    expect([...sent].sort((a, b) => a.number - b.number)).toEqual([
      { number: 2, value: "" },
      { number: 3, value: "iii" },
    ]);
    expect(menu(2)).toHaveValue("");
    expect(menu(3)).toHaveValue("iii");
    expect(square(2)).toHaveAccessibleName("Question 2, not answered");
    expect(item("From luxury")).toHaveTextContent("Paragraph C");
    expect(screen.getByText("Heading iii moved here from paragraph B.")).toHaveAttribute(
      "role",
      "status",
    );
  });
});

describe("finding the paragraph", () => {
  it("shows the paragraph in the passage from its question", () => {
    show();
    fireEvent.click(screen.getByRole("tab", { name: "Questions" }));
    fireEvent.click(screen.getByRole("button", { name: "Show paragraph B in the passage" }));
    expect(screen.getByRole("region", { name: "Passage" })).toHaveAttribute("data-on");
    const paragraph = screen.getByText("Cyclists asked councils for smooth roads.").closest("p");
    expect(paragraph).toHaveFocus();
    expect(paragraph).toHaveAttribute("data-found");
  });

  it("has a flag on each paragraph's question", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Flag question 2 to come back to" }));
    expect(square(2)).toHaveAccessibleName("Question 2, not answered, flagged");
  });
});
