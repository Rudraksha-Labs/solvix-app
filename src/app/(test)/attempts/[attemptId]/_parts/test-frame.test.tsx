import { act, fireEvent, render, screen, within } from "@testing-library/react";

import type { ReadingSheet } from "@/modules/attempts";

import { TestFrame, type ShownAttempt } from "./test-frame";
import type { SaveAction, SubmitAction } from "./use-attempt";

// Ticket 19 (stories 72 to 82; prototype: the test frame): the running test on its own, with no
// menus; an answer shows at once and is saved with a "Saved" sign; "Leave test" warns that the
// timer keeps running; Submit says what is unanswered and asks first; at zero it submits.

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../actions", () => ({ saveMyAnswers: vi.fn(), submitMyAttempt: vi.fn() }));

const ATTEMPT_ID = "1c9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
const NOW = Date.UTC(2026, 11, 10, 6, 0, 0);
const MINUTE = 60 * 1000;

const SHEET: ReadingSheet = {
  module: "reading",
  passages: [
    {
      title: "After dark",
      paragraphs: [{ letter: "A", text: "Night markets open after dark." }],
      groups: [
        {
          type: "multiple_choice",
          instruction: "Choose the correct letter.",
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
          questions: [1, 2, 3].map((number) => ({
            number: number,
            numbers: [number],
            prompt: `Question ${String(number)} prompt`,
            options: [
              { id: "A", text: "One" },
              { id: "B", text: "Two" },
            ],
            paragraph: null,
          })),
        },
      ],
    },
  ],
};

const ATTEMPT: ShownAttempt = {
  attemptId: ATTEMPT_ID,
  title: "Night markets",
  module: "reading",
  minutes: 5,
  deadline: NOW + 5 * MINUTE,
  now: NOW,
  answers: { 1: "A" },
  sheet: SHEET,
};

const saved = { ok: true, data: { ok: true, deadline: NOW + 5 * MINUTE, now: NOW } } as const;

function show() {
  const save = vi.fn<SaveAction>(() => Promise.resolve(saved));
  const submit = vi.fn<SubmitAction>(() =>
    Promise.resolve({ ok: true, data: { ok: true, attemptId: ATTEMPT_ID } }),
  );
  render(
    <TestFrame
      attempt={ATTEMPT}
      save={save}
      submit={submit}
      chooseTheme={() => Promise.resolve()}
    />,
  );
  return { save, submit };
}

/** One question's options, found by its name. */
function question(number: number): HTMLElement {
  const prompt = `Question ${String(number)} prompt`;
  return screen.getByRole("radiogroup", { name: (name) => name.includes(prompt) });
}

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  vi.useFakeTimers();
  window.localStorage.clear();
  Object.values(router).forEach((fn) => fn.mockReset());
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the running test", () => {
  it("shows the Test with the answers so far, the time left and no menus", () => {
    show();
    expect(screen.getByRole("heading", { name: "Night markets" })).toBeInTheDocument();
    expect(screen.getByRole("timer")).toHaveTextContent("5:00");
    expect(within(question(1)).getByRole("radio", { name: "A One" })).toBeChecked();
    expect(screen.getByText("1 of 3 answered")).toBeInTheDocument();
    expect(screen.getAllByRole("navigation").map((nav) => nav.getAttribute("aria-label"))).toEqual([
      "Questions",
    ]);
    expect(document.querySelector("[data-running-test]")).not.toBeNull();
  });

  it("shows an answer at once and saves it, saying Saved", async () => {
    const { save } = show();
    fireEvent.click(within(question(2)).getByRole("radio", { name: "B Two" }));
    expect(screen.getByText("2 of 3 answered")).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(save).toHaveBeenCalledWith({
      attemptId: ATTEMPT_ID,
      answers: [{ number: 2, value: "B" }],
    });
    expect(screen.getAllByRole("status").some((el) => el.textContent === "Saved")).toBe(true);
  });

  it("warns before leaving that the timer keeps running", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Leave test" }));
    const dialog = screen.getByRole("dialog", { name: "Leave the test?" });
    expect(dialog).toHaveTextContent("The timer keeps running while you are away");
    fireEvent.click(within(dialog).getByRole("button", { name: "Stay here" }));
    expect(router.push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Leave test" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Leave test" }));
    expect(router.push).toHaveBeenCalledWith("/");
  });

  it("says what is unanswered before submitting, and submits only when asked", async () => {
    const { submit } = show();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    const dialog = screen.getByRole("dialog", { name: "Submit your answers?" });
    expect(dialog).toHaveTextContent("2 of 3 questions are unanswered: 2, 3.");
    expect(dialog).toHaveTextContent("5:00 is left on the timer.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep working" }));
    expect(submit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await act(async () => {
      fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Submit" }));
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(submit).toHaveBeenCalledWith({ attemptId: ATTEMPT_ID });
    expect(router.replace).toHaveBeenCalledWith(`/results/${ATTEMPT_ID}`);
  });

  it("submits by itself at zero", async () => {
    const { submit } = show();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5 * MINUTE + 500);
    });
    expect(submit).toHaveBeenCalledWith({ attemptId: ATTEMPT_ID });
    expect(router.replace).toHaveBeenCalledWith(`/results/${ATTEMPT_ID}`);
  });
});
