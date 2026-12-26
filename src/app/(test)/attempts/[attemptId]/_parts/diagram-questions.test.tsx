import { act, fireEvent, render, screen, within } from "@testing-library/react";

import type { ReadingSheet, SheetGroup } from "@/modules/attempts";

import { TestFrame, type ShownAttempt } from "./test-frame";
import type { SaveAction, SubmitAction } from "./use-attempt";

// Ticket 09 (spec stories 63 to 68): a Diagram Label Completion group shows its diagram, described
// by its instruction, with "Open larger", above one box per label; a diagram that cannot be had or
// does not load says so with "Try again". Typing works as for Short Answer.

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../actions", () => ({ saveMyAnswers: vi.fn(), submitMyAttempt: vi.fn() }));

const ATTEMPT_ID = "5b0e7f43-1d7c-4a8e-9d55-0c1e2f3a4b5c";
const NOW = Date.UTC(2026, 11, 10, 6, 0, 0);
const MINUTE = 60 * 1000;

const DIAGRAM: SheetGroup = {
  type: "diagram_label_completion",
  instruction: "Label the diagram. Write NO MORE THAN TWO WORDS for each answer.",
  wordLimit: 2,
  text: null,
  headings: null,
  wordList: null,
  letters: null,
  lettersReusable: false,
  image: "https://files.example/diagram.png?signature=short",
  choose: 1,
  table: null,
  steps: null,
  questions: [
    { number: 1, numbers: [1], prompt: "Label 1", options: null, paragraph: null },
    { number: 2, numbers: [2], prompt: "Label 2", options: null, paragraph: null },
  ],
};

let groups: readonly SheetGroup[] = [DIAGRAM];

const SHEET = (): ReadingSheet => ({
  module: "reading",
  passages: [
    {
      title: "The bicycle",
      paragraphs: [{ letter: "A", text: "A wheel, a chain and a frame." }],
      groups,
    },
  ],
});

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
    sheet: SHEET(),
  };
  const frame = (shown: ShownAttempt) => (
    <TestFrame attempt={shown} save={save} submit={submit} chooseTheme={() => Promise.resolve()} />
  );
  const page = render(frame(attempt));
  return {
    save,
    /** The page as the server draws it again after a refresh, with the groups as they are now. */
    drawnAgain: (): void => {
      page.rerender(frame({ ...attempt, sheet: SHEET() }));
    },
  };
}

const box = (number: number) =>
  screen.getByRole("textbox", { name: `Answer to question ${String(number)}` });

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

describe("Diagram Label Completion", () => {
  beforeEach(() => {
    groups = [DIAGRAM];
  });

  it("shows the diagram described by its instruction, then a box for each label", () => {
    show();
    const group = screen.getByRole("region", {
      name: "Questions 1 to 2: Diagram Label Completion",
    });
    const picture = within(group).getByRole("img", { name: DIAGRAM.instruction });
    expect(picture.getAttribute("src")).toContain("signature=short");
    expect(within(group).getByText("Label 1")).toBeInTheDocument();
    expect(box(1)).toHaveAttribute("data-wide");
    expect(box(2)).toHaveValue("");
  });

  it("opens the diagram larger", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Open larger" }));
    const sheet = screen.getByRole("dialog", { name: "The diagram" });
    expect(within(sheet).getByRole("img", { name: DIAGRAM.instruction })).toBeInTheDocument();
  });

  it("saves a label and warns over the limit without stopping", async () => {
    const { save } = show();
    fireEvent.change(box(2), { target: { value: "front toothed wheel" } });
    await settle();
    expect(save).toHaveBeenCalledWith({
      attemptId: ATTEMPT_ID,
      answers: [{ number: 2, value: "front toothed wheel" }],
    });
    expect(screen.getByText(/This answer has 3 words; the limit is two/)).toBeInTheDocument();
  });

  it("says in words when the diagram does not load, and tries again", () => {
    show();
    fireEvent.error(screen.getByRole("img", { name: DIAGRAM.instruction }));
    expect(screen.getByText("The diagram did not load.").closest("[role=status]")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByRole("img", { name: DIAGRAM.instruction })).toBeInTheDocument();
  });

  it("asks for a new address on Try again, so one that ran out is replaced", () => {
    const { drawnAgain } = show({ 1: "chain" });
    router.refresh.mockClear();
    fireEvent.error(screen.getByRole("img", { name: DIAGRAM.instruction }));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    // The old address fails once more before the new one comes: the new one still shows.
    fireEvent.error(screen.getByRole("img", { name: DIAGRAM.instruction }));
    groups = [{ ...DIAGRAM, image: "https://files.example/diagram.png?signature=new" }];
    drawnAgain();
    const picture = screen.getByRole("img", { name: DIAGRAM.instruction });
    expect(picture.getAttribute("src")).toContain("signature=new");
    expect(screen.queryByText("The diagram did not load.")).toBeNull();
    expect(box(1)).toHaveValue("chain");
  });

  it("says so when the diagram cannot be had, and asks the page again", () => {
    groups = [{ ...DIAGRAM, image: null }];
    show();
    expect(screen.queryByRole("img", { name: DIAGRAM.instruction })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(router.refresh).toHaveBeenCalled();
  });
});
