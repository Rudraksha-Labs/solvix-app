import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { FailedList } from "./failed-list";
import { FlaggedList } from "./flagged-list";
import { SampleList } from "./sample-list";
import type { FailedShown, MarkingShown, SampleShown } from "./shown";

// Ticket 32 (stories 249 to 251; prototype: Admin, AI Marking): failed Markings with "Run again";
// flagged Markings opening with every marking side by side and the band the Student already
// sees, kept or changed with a reason checked before anything is sent; the daily sample opening
// to read as it was marked, with what the Student's Tier showed them.

const actions = vi.hoisted(() => ({
  runAgainAction: vi.fn(),
  keepBandAction: vi.fn(),
  changeBandAction: vi.fn(),
}));
vi.mock("../actions", () => actions);
vi.mock("../../settings/actions", () => ({ testAiConnection: vi.fn() }));

const NOW = new Date("2026-12-10T06:00:00Z");
const MARKING = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";

const FLAGGED: MarkingShown = {
  markingId: MARKING,
  attemptId: "1b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c",
  studentId: "2b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c",
  student: "Rohan Basnet",
  title: "Academic Writing 1",
  place: 2,
  task: 2,
  markedAt: new Date("2026-12-10T03:10:00Z"),
  shown: 6.5,
  band: 6.5,
  read: null,
  readBy: null,
  disagreed: [{ criterion: "Lexical Resource", bands: [5.5, 6.5, 6] }],
  outOfLine: null,
  depth: "bands",
  criteria: [
    "Task Response",
    "Coherence and Cohesion",
    "Lexical Resource",
    "Grammatical Range and Accuracy",
  ],
  runs: [
    {
      ordinal: 1,
      provider: "openai",
      model: "m",
      checklistVersion: 1,
      milliseconds: 900,
      bands: [6.5, 6.5, 5.5, 6],
      taskBand: 6,
    },
    {
      ordinal: 2,
      provider: "openai",
      model: "m",
      checklistVersion: 1,
      milliseconds: 900,
      bands: [6.5, 6.5, 6.5, 6],
      taskBand: 6.5,
    },
    {
      ordinal: 3,
      provider: "openai",
      model: "m",
      checklistVersion: 1,
      milliseconds: 900,
      bands: [6.5, 6.5, 6, 6],
      taskBand: 6.5,
    },
  ],
  given: [6.5, 6.5, 6, 6],
  change: null,
  taskText: "Some say cities should ban cars.",
  answer: "Cars should be <b>banned</b> in city centres.",
  comments: [],
  tierRank: 1,
  trial: false,
  tier: { name: "Plus", rank: 1, trial: false },
};

function flagged(toRead: readonly MarkingShown[], read: readonly MarkingShown[] = []) {
  return render(
    <ToastProvider>
      <FlaggedList toRead={toRead} read={read} now={NOW} />
    </ToastProvider>,
  );
}

function openFlagged(): HTMLElement {
  flagged([FLAGGED]);
  fireEvent.click(
    screen.getByRole("button", { name: "Open it: Rohan Basnet, Academic Writing 1, Task 2" }),
  );
  return screen.getByRole("dialog", { name: "Rohan Basnet: flagged Marking" });
}

const sentOf = (mock: ReturnType<typeof vi.fn>): unknown => {
  const sent: unknown = mock.mock.calls[0]?.[1];
  return sent instanceof FormData ? Object.fromEntries(sent.entries()) : null;
};

beforeEach(() => {
  Object.values(actions).forEach((action) => action.mockReset());
});

describe("the flagged Markings (story 250)", () => {
  it("lists those to read with why and the band the Student already sees", () => {
    flagged([FLAGGED]);
    const list = screen.getByRole("list", { name: "Flagged Markings to read" });
    expect(list).toHaveTextContent("Rohan Basnet, Academic Writing 1, Task 2");
    expect(list).toHaveTextContent("Today, 08:55");
    expect(list).toHaveTextContent("Lexical Resource 5.5, 6.5 and 6.0");
    expect(list).toHaveTextContent("The Student sees 6.5");
    expect(list).toHaveTextContent("To read");
  });

  it("says when every one has been read", () => {
    flagged([]);
    expect(screen.getByText("Every flagged Marking has been read.")).toBeInTheDocument();
  });

  it("opens with every marking side by side, the band given, and the answer as text", () => {
    const dialog = openFlagged();
    expect(within(dialog).getByRole("status")).toHaveTextContent(
      "The Student already sees 6.5 (shown straight away).",
    );
    const table = within(dialog).getByRole("table", { name: "Bands by Criterion" });
    const heads = within(table)
      .getAllByRole("columnheader")
      .map((head) => head.textContent);
    expect(heads).toEqual([
      "Criterion",
      "First marking",
      "Second marking",
      "Third marking",
      "Band given",
    ]);
    const lexical = within(table).getByRole("row", { name: /Lexical Resource/ });
    expect(lexical).toHaveTextContent("(more than half a band apart)");
    expect(lexical).toHaveTextContent("5.56.56.06.0");
    expect(within(table).getByRole("row", { name: /Task band/ })).toHaveTextContent("6.06.56.56.5");
    expect(dialog).toHaveTextContent("Every band is an estimate.");
  });

  it("opens the task and the answer in a pop-up of their own, as text", () => {
    const dialog = openFlagged();
    expect(dialog).not.toHaveTextContent("Cars should be");
    fireEvent.click(within(dialog).getByRole("button", { name: "Read the task and the answer" }));
    const text = screen.getByRole("dialog", { name: "Rohan Basnet: the task and the answer" });
    expect(within(text).getByRole("region", { name: "The task" })).toBeInTheDocument();
    const answer = within(text).getByRole("region", { name: "The Student's answer" });
    expect(
      within(answer).getByText("Cars should be <b>banned</b> in city centres."),
    ).toBeInTheDocument();
    expect(text.querySelector("b")?.textContent).not.toBe("banned");
  });

  it("is a wide pop-up, as is the task and the answer's", () => {
    const dialog = openFlagged();
    expect(dialog).toHaveAttribute("data-wide", "true");
    fireEvent.click(within(dialog).getByRole("button", { name: "Read the task and the answer" }));
    expect(
      screen.getByRole("dialog", { name: "Rohan Basnet: the task and the answer" }),
    ).toHaveAttribute("data-wide", "true");
  });

  it("keeps the band", async () => {
    actions.keepBandAction.mockResolvedValue({ ok: true, data: { ok: true } });
    const dialog = openFlagged();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep this band" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(sentOf(actions.keepBandAction)).toEqual({ markingId: MARKING });
    expect(
      await screen.findByText("Kept at 6.5. Rohan Basnet's Result stays as it is."),
    ).toBeInTheDocument();
  });

  it("asks for a reason before changing the band, and sends nothing without one", () => {
    const dialog = openFlagged();
    fireEvent.click(within(dialog).getByRole("button", { name: "Change the band" }));
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Change the band and tell the Student" }),
    );
    expect(
      within(dialog).getByText("Write why the band changes. The Student will read it."),
    ).toBeInTheDocument();
    expect(actions.changeBandAction).not.toHaveBeenCalled();
  });

  it.each(HOSTILE_STRINGS.filter((text) => /[<>]/.test(text)))(
    "refuses the reason %s before sending",
    (reason) => {
      const dialog = openFlagged();
      fireEvent.click(within(dialog).getByRole("button", { name: "Change the band" }));
      fireEvent.change(within(dialog).getByLabelText("Why the band changes"), {
        target: { value: reason },
      });
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Change the band and tell the Student" }),
      );
      expect(actions.changeBandAction).not.toHaveBeenCalled();
    },
  );

  it("changes the band with the reason and says the Student was told", async () => {
    actions.changeBandAction.mockResolvedValue({ ok: true, data: { ok: true, from: 6.5, to: 7 } });
    const dialog = openFlagged();
    fireEvent.click(within(dialog).getByRole("button", { name: "Change the band" }));
    fireEvent.change(within(dialog).getByLabelText("New task band"), { target: { value: "7.0" } });
    fireEvent.change(within(dialog).getByLabelText("Why the band changes"), {
      target: { value: "The range of words is wide." },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Change the band and tell the Student" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(sentOf(actions.changeBandAction)).toEqual({
      markingId: MARKING,
      band: "7.0",
      reason: "The range of words is wide.",
    });
    expect(await screen.findByText("Changed to 7.0. Rohan Basnet was told.")).toBeInTheDocument();
  });

  it("says why a change was refused, in place", async () => {
    actions.changeBandAction.mockResolvedValue({
      ok: true,
      data: { ok: false, reason: "already-read" },
    });
    const dialog = openFlagged();
    fireEvent.click(within(dialog).getByRole("button", { name: "Change the band" }));
    fireEvent.change(within(dialog).getByLabelText("Why the band changes"), {
      target: { value: "The range of words is wide." },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Change the band and tell the Student" }),
    );
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Another Admin has read this Marking already.",
    );
  });

  it("lists those read, changed with who and when, opening without the buttons", () => {
    const at = new Date("2026-12-10T05:00:00Z");
    const changed: MarkingShown = {
      ...FLAGGED,
      band: 7,
      read: { state: "changed", adminId: "a", at },
      readBy: "Bikash",
      change: { from: 6.5, to: 7, reason: "Wide range.", adminId: "a", at },
    };
    flagged([], [changed]);
    const list = screen.getByRole("list", { name: "Flagged Markings read" });
    expect(list).toHaveTextContent(
      "Changed from 6.5 to 7.0; the Student was told · by Bikash, Today, 10:45",
    );
    fireEvent.click(within(list).getByRole("button", { name: /Open it again/ }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Changed to 7.0 by Bikash: Wide range.");
    expect(
      within(dialog).queryByRole("button", { name: "Keep this band" }),
    ).not.toBeInTheDocument();
  });
});

describe("the failed Markings (story 249)", () => {
  const FAILED: FailedShown = {
    markingId: MARKING,
    attemptId: FLAGGED.attemptId,
    studentId: FLAGGED.studentId,
    student: "Prakash Giri",
    title: "Academic Writing 1",
    place: 2,
    tries: 6,
    problem: "timeout",
    failedAt: new Date("2026-12-09T15:29:00Z"),
  };

  it("lists each with its tries and why, and runs one again", async () => {
    actions.runAgainAction.mockResolvedValue({ ok: true, data: { ok: true } });
    render(
      <ToastProvider>
        <FailedList failed={[FAILED]} now={NOW} />
      </ToastProvider>,
    );
    const list = screen.getByRole("list", { name: "Failed Markings" });
    expect(list).toHaveTextContent(
      "Yesterday, 21:14 · 6 tries · The AI Provider did not answer in time",
    );
    expect(screen.getByText(/being prepared/)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Run again: Prakash Giri, Academic Writing 1, Task 2" }),
    );
    expect(
      await screen.findByText(/Running again\. Prakash Giri's Result shows/),
    ).toBeInTheDocument();
    expect(sentOf(actions.runAgainAction)).toEqual({ markingId: MARKING });
  });

  it("says when none has failed", () => {
    render(<FailedList failed={[]} now={NOW} />);
    expect(screen.getByText("No Marking has failed.")).toBeInTheDocument();
  });
});

describe("the random sample (story 251)", () => {
  const SAMPLE: SampleShown = {
    attemptId: FLAGGED.attemptId,
    student: "Sushma Karki",
    title: "Academic Writing 1",
    markedAt: new Date("2026-12-09T10:35:00Z"),
    band: 7,
    tasks: [
      {
        ...FLAGGED,
        student: "Sushma Karki",
        depth: "detailed",
        tier: { name: "Max", rank: 2, trial: false },
        comments: [
          {
            criterion: "Lexical Resource",
            wentWell: [],
            wentWrong: [{ text: "A word is repeated.", quote: "very very" }],
          },
        ],
      },
    ],
  };

  it("lists each Attempt with its Writing band as an estimate, opening to read as marked", () => {
    render(<SampleList sample={[SAMPLE]} now={NOW} />);
    const list = screen.getByRole("list", { name: "Recent Markings" });
    expect(list).toHaveTextContent("Yesterday, 16:20 · Writing band 7.0, an estimate");
    fireEvent.click(
      screen.getByRole("button", { name: "Read it: Sushma Karki, Academic Writing 1" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Sushma Karki: Academic Writing 1" });
    expect(dialog).toHaveTextContent("Max");
    expect(dialog).toHaveTextContent("A word is repeated.");
    expect(dialog).toHaveTextContent("“very very”");
    expect(dialog).toHaveTextContent(
      "This Student's Tier showed them the bands, what went wrong under each Criterion and the Model Answer.",
    );
  });

  it("says when no sample has been drawn yet", () => {
    render(<SampleList sample={[]} now={NOW} />);
    expect(screen.getByText(/No sample yet/)).toBeInTheDocument();
  });
});
