import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { StartButton, type StartAction } from "./start-button";
import {
  allowanceWords,
  askWords,
  noneLeftWords,
  notOnTierWords,
  questionsWords,
  passageWords,
  recordingWords,
  START,
  taskWords,
} from "./words";

// Ticket 19 (story 71; decision 127; prototype: Start page): one confirmation before the timer
// starts. "Not yet" or Escape closes it and nothing is sent; only "Start the test" starts.

vi.mock("../actions", () => ({ startTest: vi.fn() }));
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const TEST_ID = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
const ATTEMPT_ID = "1c9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";

function show(start: StartAction): void {
  render(<StartButton testId={TEST_ID} minutes={60} kind="module" left={7} start={start} />);
}

beforeEach(() => {
  router.push.mockReset();
  router.refresh.mockReset();
});

describe("the start confirmation", () => {
  it("asks once, with the length, no pausing and the allowance, Not yet first", () => {
    const start = vi.fn<StartAction>();
    show(start);
    fireEvent.click(screen.getByRole("button", { name: "Start the 60-minute timer" }));
    const dialog = screen.getByRole("dialog", { name: "Start the test now?" });
    expect(dialog).toHaveTextContent(
      "The 60-minute timer starts as soon as the test opens and cannot be paused. It uses 1 of this month's Module Mocks (7 left).",
    );
    expect(dialog).not.toHaveTextContent("The test opens at once");
    const buttons = within(dialog)
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(buttons.slice(-2)).toEqual(["Not yet", "Start the test"]);
    expect(start).not.toHaveBeenCalled();
  });

  it("sends nothing when Not yet or Escape closes it", () => {
    const start = vi.fn<StartAction>();
    show(start);
    fireEvent.click(screen.getByRole("button", { name: "Start the 60-minute timer" }));
    fireEvent.click(screen.getByRole("button", { name: "Not yet" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start the 60-minute timer" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(start).not.toHaveBeenCalled();
  });

  it("starts only on Start the test, then opens the Attempt", async () => {
    const start = vi.fn<StartAction>(() =>
      Promise.resolve({ ok: true, data: { ok: true, attemptId: ATTEMPT_ID } }),
    );
    show(start);
    fireEvent.click(screen.getByRole("button", { name: "Start the 60-minute timer" }));
    fireEvent.click(screen.getByRole("button", { name: "Start the test" }));
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith(`/attempts/${ATTEMPT_ID}`);
    });
    expect(start).toHaveBeenCalledWith({ testId: TEST_ID });
  });

  it("opens the Attempt already in progress instead of a second", async () => {
    show(() =>
      Promise.resolve({
        ok: true,
        data: { ok: false, reason: "in_progress", attemptId: ATTEMPT_ID },
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Start the 60-minute timer" }));
    fireEvent.click(screen.getByRole("button", { name: "Start the test" }));
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith(`/attempts/${ATTEMPT_ID}`);
    });
  });

  it("says so when the start is refused or fails, and shows the page again", async () => {
    show(() => Promise.reject(new Error("offline")));
    fireEvent.click(screen.getByRole("button", { name: "Start the 60-minute timer" }));
    fireEvent.click(screen.getByRole("button", { name: "Start the test" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The test did not start.");
    expect(router.refresh).toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe("the start page's words", () => {
  it("names what is inside", () => {
    expect(passageWords(1, "After dark")).toBe("One passage: “After dark”");
    expect(passageWords(3, null)).toBe("3 passages");
    expect(recordingWords(1)).toBe(
      "One recording, played once, then 30 seconds to check your answers. A sound check comes first.",
    );
    expect(recordingWords(4)).toBe(
      "4 parts, each played once, with 30 seconds after each to check your answers. A sound check comes first.",
    );
    expect(questionsWords(1)).toBe("1 question");
    expect(questionsWords(40)).toBe("40 questions");
  });

  it("names a Writing Test's tasks, their minimum and their pictures (ticket 27)", () => {
    expect(taskWords({ name: "Task 1", minWords: 150, picture: true })).toBe(
      "Task 1: describe the picture in at least 150 words",
    );
    expect(taskWords({ name: "Task 2", minWords: 250, picture: false })).toBe(
      "Task 2: at least 250 words",
    );
    expect(taskWords({ name: null, minWords: 50, picture: false })).toBe(
      "One task: at least 50 words",
    );
    expect(START.noPasting).toBe(
      "Type your answer: pasting and the browser's spelling help are switched off.",
    );
  });

  it("names the allowance and why a test cannot start", () => {
    expect(allowanceWords("express", 4, "1 January")).toBe(
      "Uses 1 of this month's Express Mocks. You have 4 left; the count starts again on 1 January.",
    );
    expect(askWords(5, "express", 4)).toContain("(4 left)");
    expect(askWords(5, "express", 4)).toContain("starts as soon as the test opens");
    expect(askWords(30, "module", 2, "listening")).toBe(
      "The 30-minute timer starts with the recording, after a sound check, and cannot be paused. It uses 1 of this month's Module Mocks (2 left).",
    );
    expect(notOnTierWords("module", "Plus")).toBe("Module Mocks come with Plus.");
    expect(notOnTierWords("module", null)).toBe("Module Mocks are not part of your Tier.");
    expect(noneLeftWords("express", "1 January")).toContain("starts again on 1 January");
  });
});
