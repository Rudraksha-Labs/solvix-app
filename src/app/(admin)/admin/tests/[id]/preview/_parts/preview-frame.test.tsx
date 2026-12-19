import { act, fireEvent, render, screen, within } from "@testing-library/react";

import type { ReadingSheet } from "@/modules/attempts";
import type { ReadingResult } from "@/modules/results";

import { PreviewFrame, type PreviewTest } from "./preview-frame";
import type { PreviewAction } from "./stand-ins";

// Ticket 29 (story 225): an Admin previews a Test on the very screens a Student takes. Answers
// stay in the browser until Submit, which sends them once to be marked and shows the Result as a
// Student on the highest Tier sees it, saying nothing was kept; "Leave test" goes back to the form.

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/admin" }));
vi.mock("@/app/(test)/attempts/[attemptId]/actions", () => ({}));

const TEST_ID = "5b0e4d43-7a43-4d4b-9f39-0b8f9c1d2e3f";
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
          questions: [1, 2].map((number) => ({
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

const TEST: PreviewTest = {
  id: TEST_ID,
  title: "Night markets",
  module: "reading",
  kind: "module",
  minutes: 20,
  sheet: SHEET,
};

const RESULT: ReadingResult = {
  state: "submitted",
  attemptId: "preview",
  testId: TEST_ID,
  title: "Night markets",
  module: "reading",
  kind: "module",
  trial: false,
  submittedAt: new Date("2026-12-04T06:04:00Z"),
  submittedBy: "student",
  secondsTaken: 120,
  score: { right: 1, total: 2 },
  band: 4.5,
  byType: [{ type: "multiple_choice", right: 1, total: 2 }],
  explanations: true,
  locked: { band: false, byType: false, explanations: false },
  questions: [1, 2].map((number) => ({
    number,
    type: "multiple_choice",
    prompt: `Question ${String(number)} prompt`,
    answer: number === 1 ? "B. Two" : null,
    correctAnswer: "B. Two",
    right: number === 1,
    reason: null,
    explanation: { text: `Because of paragraph A (${String(number)}).`, source: "A" },
    whyWrong: null,
  })),
};

function show() {
  const sent: FormData[] = [];
  const send = vi.fn<PreviewAction>((_previous, data) => {
    sent.push(data);
    return Promise.resolve({ ok: true, data: { ok: true, result: RESULT } });
  });
  render(
    <PreviewFrame test={TEST} tierName="Max" send={send} chooseTheme={() => Promise.resolve()} />,
  );
  return { send, sent };
}

function question(number: number): HTMLElement {
  const prompt = `Question ${String(number)} prompt`;
  return screen.getByRole("radiogroup", { name: (name) => name.includes(prompt) });
}

async function submitNow(): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
  await act(async () => {
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Submit" }));
    await vi.advanceTimersByTimeAsync(10);
  });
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

describe("an Admin's preview of a Test", () => {
  it("starts with the Module, the Test Kind and the length, and opens at phone width", () => {
    const open = vi.fn();
    vi.stubGlobal("open", open);
    show();
    expect(screen.getByText("Module Mock")).toBeInTheDocument();
    expect(screen.getByText("20 minutes")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open at phone width" }));
    expect(open).toHaveBeenCalledWith(
      `/admin/tests/${TEST_ID}/preview`,
      "solvix-preview",
      "popup,width=390,height=844",
    );
  });

  it("runs the Student's screens, saying it is a preview, with the Test's whole time", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Start the preview" }));
    expect(screen.getByRole("heading", { name: "Preview: Night markets" })).toBeInTheDocument();
    expect(screen.getByRole("timer")).toHaveTextContent("20:00");
  });

  it("keeps the answers in the browser until Submit, then shows the Result, keeping nothing", async () => {
    const { send, sent } = show();
    fireEvent.click(screen.getByRole("button", { name: "Start the preview" }));
    fireEvent.click(within(question(1)).getByRole("radio", { name: "B Two" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * MINUTE);
    });
    expect(send).not.toHaveBeenCalled();
    await submitNow();
    expect(send).toHaveBeenCalledTimes(1);
    expect(sent[0]?.get("testId")).toBe(TEST_ID);
    expect(sent[0]?.get("answers")).toBe(
      JSON.stringify({ module: "reading", answers: [{ number: 1, value: "B" }] }),
    );
    expect(sent[0]?.get("seconds")).toBe("120");
    expect(router.replace).not.toHaveBeenCalled();
    expect(
      screen.getByText("Preview: the Result as a Max Student sees it. Nothing was kept."),
    ).toBeInTheDocument();
    expect(screen.getByText("Estimated Band Score")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the form" })).toHaveAttribute(
      "href",
      `/admin/tests/${TEST_ID}/edit`,
    );
  });

  it("takes it again from the start", async () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Start the preview" }));
    fireEvent.click(within(question(1)).getByRole("radio", { name: "B Two" }));
    await submitNow();
    fireEvent.click(screen.getByRole("button", { name: "Take it again" }));
    expect(within(question(1)).getByRole("radio", { name: "B Two" })).not.toBeChecked();
  });

  it("goes back to the form on Leave test, saying nothing is kept", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Start the preview" }));
    fireEvent.click(screen.getByRole("button", { name: "Leave test" }));
    const dialog = screen.getByRole("dialog", { name: "Leave the test?" });
    expect(dialog).toHaveTextContent("This is a preview: nothing you answer is kept.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Leave test" }));
    expect(router.push).toHaveBeenCalledWith(`/admin/tests/${TEST_ID}/edit`);
  });

  it("says so when the answers could not be marked", async () => {
    render(
      <PreviewFrame
        test={TEST}
        tierName="Max"
        send={() => Promise.resolve({ ok: true, data: { ok: false, reason: "not_found" } })}
        chooseTheme={() => Promise.resolve()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Start the preview" }));
    await submitNow();
    expect(screen.getByText(/cannot be previewed now/)).toBeInTheDocument();
  });
});
