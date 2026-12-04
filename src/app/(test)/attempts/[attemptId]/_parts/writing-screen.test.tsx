import { act, createEvent, fireEvent, render, screen, within } from "@testing-library/react";

import type { WritingSheet } from "@/modules/attempts";

import { TestFrame, type ShownAttempt } from "./test-frame";
import type { SaveAction, SubmitAction } from "./use-attempt";
import { WRITING, WRITING_TIMING } from "./words";

// Ticket 27 (stories 109 to 117; prototype: Writing test): the task beside the box (above it on a
// phone, folding away while typing), the picture enlarged on request, the live word count, Task 1
// and Task 2 under one timer with tabs that each show their count, pasting refused, the writing
// saved when typing stops and every few seconds, and Submit saying each task's words.

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../actions", () => ({ saveMyAnswers: vi.fn(), submitMyAttempt: vi.fn() }));

const ATTEMPT_ID = "6a2e1f3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
const NOW = Date.UTC(2026, 11, 10, 6, 0, 0);
const MINUTE = 60 * 1000;
const PICTURE = "https://store.example/chart.png?signed";

const MODULE_SHEET: WritingSheet = {
  module: "writing",
  tasks: [
    {
      number: 1,
      name: "Task 1",
      text: "The chart shows internet access in three districts.",
      image: PICTURE,
      minWords: 150,
    },
    {
      number: 2,
      name: "Task 2",
      text: "Some people think young people should leave their home town.",
      image: null,
      minWords: 250,
    },
  ],
};

const EXPRESS_SHEET: WritingSheet = {
  module: "writing",
  tasks: [{ number: 1, name: null, text: "Compare two rivers.", image: null, minWords: 50 }],
};

function attemptOf(sheet: WritingSheet, answers: Record<number, string> = {}): ShownAttempt {
  return {
    attemptId: ATTEMPT_ID,
    title: sheet.tasks.length > 1 ? "Academic Writing 1" : "Two rivers",
    module: "writing",
    minutes: sheet.tasks.length > 1 ? 60 : 10,
    deadline: NOW + 60 * MINUTE,
    now: NOW,
    answers,
    sheet,
  };
}

const saved = { ok: true, data: { ok: true, deadline: NOW + 60 * MINUTE, now: NOW } } as const;

function show(sheet: WritingSheet = MODULE_SHEET, answers: Record<number, string> = {}) {
  const save = vi.fn<SaveAction>(() => Promise.resolve(saved));
  const submit = vi.fn<SubmitAction>(() =>
    Promise.resolve({ ok: true, data: { ok: true, attemptId: ATTEMPT_ID } }),
  );
  render(
    <TestFrame
      attempt={attemptOf(sheet, answers)}
      save={save}
      submit={submit}
      chooseTheme={() => Promise.resolve()}
    />,
  );
  return { save, submit };
}

const box = (name: string): HTMLTextAreaElement => screen.getByRole("textbox", { name });

function write(name: string, text: string): void {
  fireEvent.change(box(name), { target: { value: text } });
}

let phone = false;

beforeEach(() => {
  phone = false;
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("max-width") ? phone : !phone,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  vi.useFakeTimers();
  window.localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a Writing Module Mock (story 112)", () => {
  it("shows Task 1 beside its box under one timer, with a tab for each task", () => {
    show();
    expect(screen.getByRole("heading", { name: "Academic Writing 1" })).toBeInTheDocument();
    expect(screen.getByRole("timer")).toHaveTextContent("1:00:00");
    const tabs = within(screen.getByRole("tablist", { name: WRITING.tasks })).getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Task 1 · 0 words", "Task 2 · 0 words"]);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText(MODULE_SHEET.tasks[0]?.text ?? "")).toBeVisible();
    expect(screen.getByText("Write at least 150 words.")).toBeInTheDocument();
    expect(box("Your answer to Task 1")).toBeVisible();
  });

  it("moves to Task 2 and back, keeping each task's text and count", () => {
    show();
    write("Your answer to Task 1", "Three words here");
    fireEvent.click(screen.getByRole("tab", { name: /Task 2/ }));
    expect(screen.getByRole("tab", { name: /Task 2/ })).toHaveAttribute("aria-selected", "true");
    expect(box("Your answer to Task 2")).toBeVisible();
    expect(box("Your answer to Task 2")).toHaveValue("");
    write("Your answer to Task 2", "Two words");
    expect(screen.getByRole("tab", { name: /Task 1/ })).toHaveTextContent("Task 1 · 3 words");
    expect(screen.getByRole("tab", { name: /Task 2/ })).toHaveTextContent("Task 2 · 2 words");
    fireEvent.click(screen.getByRole("tab", { name: /Task 1/ }));
    expect(box("Your answer to Task 1")).toHaveValue("Three words here");
  });

  it("opens with the writing already saved, on any device", () => {
    show(MODULE_SHEET, { 1: "Saved before", 2: "Also saved here" });
    expect(box("Your answer to Task 1")).toHaveValue("Saved before");
    expect(screen.getByRole("tab", { name: /Task 2/ })).toHaveTextContent("Task 2 · 3 words");
  });

  it("enlarges the task's picture, and closes it with Escape", () => {
    show();
    const picture = screen.getByRole("img", { name: WRITING.picture("Task 1") });
    expect(picture).toHaveAttribute("src", PICTURE);
    fireEvent.click(screen.getByRole("button", { name: WRITING.enlarge }));
    const dialog = screen.getByRole("dialog", { name: WRITING.pictureTitle("Task 1") });
    expect(within(dialog).getByRole("img")).toHaveAttribute("src", PICTURE);
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("refuses pasted text in either task", () => {
    show();
    const pasted = createEvent.paste(box("Your answer to Task 1"));
    fireEvent(box("Your answer to Task 1"), pasted);
    expect(pasted.defaultPrevented).toBe(true);
    expect(screen.getByRole("alert")).toHaveTextContent("Pasting is switched off");
  });
});

describe("saving the writing (story 116)", () => {
  it("saves a task's whole text when typing stops", async () => {
    const { save } = show();
    write("Your answer to Task 1", "The chart");
    await act(() => vi.advanceTimersByTimeAsync(WRITING_TIMING.pauseMs - 1));
    expect(save).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(save).toHaveBeenCalledWith({
      attemptId: ATTEMPT_ID,
      answers: [{ number: 1, value: "The chart" }],
    });
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
  });

  it("saves every few seconds while typing goes on", async () => {
    const { save } = show();
    let text = "";
    for (let step = 0; step < 12; step += 1) {
      text += "word ";
      write("Your answer to Task 1", text);
      await act(() => vi.advanceTimersByTimeAsync(WRITING_TIMING.pauseMs / 2));
    }
    expect(save.mock.calls.length).toBeGreaterThanOrEqual(1);
  });
});

describe("submitting the writing", () => {
  it("says each task's words against its minimum before submitting", async () => {
    const { submit } = show(MODULE_SHEET, { 1: "Enough? No." });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    const dialog = screen.getByRole("dialog", { name: "Submit your answers?" });
    expect(dialog).toHaveTextContent("Task 1: 2 words, under the minimum of 150");
    expect(dialog).toHaveTextContent("Task 2: 0 words, under the minimum of 250");
    expect(dialog).toHaveTextContent("You cannot change your answers after this.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Submit" }));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(submit).toHaveBeenCalledWith({ attemptId: ATTEMPT_ID });
    expect(router.replace).toHaveBeenCalledWith(`/results/${ATTEMPT_ID}`);
  });
});

describe("a Writing Express Mock (story 113)", () => {
  it("has one task with no tabs", () => {
    show(EXPRESS_SHEET);
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(screen.getByText(WRITING.yourTask)).toBeInTheDocument();
    expect(box("Your answer")).toBeVisible();
    expect(screen.getByText("Write at least 50 words.")).toBeInTheDocument();
  });
});

describe("on a phone (story 117)", () => {
  it("folds the task away while typing and brings it back with one tap", () => {
    phone = true;
    show(EXPRESS_SHEET);
    const brief = screen.getByRole("region", { name: WRITING.yourTask });
    expect(within(brief).getByText("Compare two rivers.")).toBeVisible();
    fireEvent.focus(box("Your answer"));
    expect(within(brief).getByText("Compare two rivers.")).not.toBeVisible();
    const showTask = within(brief).getByRole("button", { name: WRITING.showTask });
    expect(showTask).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(showTask);
    expect(within(brief).getByText("Compare two rivers.")).toBeVisible();
    expect(within(brief).getByRole("button", { name: WRITING.hideTask })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("keeps the task open while typing on a computer", () => {
    show(EXPRESS_SHEET);
    fireEvent.focus(box("Your answer"));
    expect(screen.getByText("Compare two rivers.")).toBeVisible();
  });
});
