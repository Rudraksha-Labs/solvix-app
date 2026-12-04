import { act, render, screen, within } from "@testing-library/react";

import type { CriterionMarking, MarkingView, TaskMarking } from "@/modules/marking";
import type { WritingResult, WritingTaskResult } from "@/modules/results";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { bandChangedWords, MARKING } from "../writing-words";
import { WritingResultView } from "./writing-result";
import type { WritingShown } from "./writing-shown";

// Ticket 31 (stories 128 to 133, 135 and 274; prototype: Writing Result with Marking, in each
// state, on Plus and on Max): being prepared with the text shown and the page asking again by
// itself; delayed, saying nothing need be done; ready with an estimated band for each Criterion
// in four boxes with the counted facts and, on Max, what went well and wrong with quotes; locked
// parts named with their Tier from the Settings. Every band is called an estimate.

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

function lessMotion(): void {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: true })),
  );
}

const task = (number: number): WritingTaskResult => ({
  number,
  name: `Task ${String(number)}`,
  text: `The task ${String(number)} asks for this.`,
  minWords: number === 1 ? 150 : 250,
  answer: `My answer to task ${String(number)}.`,
  words: number === 1 ? 160 : 270,
  modelAnswer: `The Model Answer to task ${String(number)}.`,
});

const BASE: WritingResult = {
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
  tasks: [task(1), task(2)],
  marking: { state: "preparing" },
  locked: { marking: false, detailed: true },
};

const NAMES = {
  1: [
    "Task Achievement",
    "Coherence and Cohesion",
    "Lexical Resource",
    "Grammatical Range and Accuracy",
  ],
  2: [
    "Task Response",
    "Coherence and Cohesion",
    "Lexical Resource",
    "Grammatical Range and Accuracy",
  ],
} as const;

function criterion(name: string, band: number, detailed: boolean): CriterionMarking {
  return {
    name,
    band,
    facts: name.startsWith("Task") ? ["270 words of 250 asked"] : ["5 paragraphs"],
    wentWell: detailed ? [{ text: `${name} went well.`, quote: "a clear opening" }] : [],
    wentWrong: detailed ? [{ text: `${name} could be better.`, quote: "both has advantage" }] : [],
  };
}

function marked(place: 1 | 2, bands: readonly number[], detailed: boolean): TaskMarking {
  return {
    place,
    band: place === 1 ? 6 : 6.5,
    checked: true,
    change: null,
    floor: null,
    criteria: NAMES[place].map((name, index) => criterion(name, bands[index] ?? 6, detailed)),
  };
}

function ready(detailed: boolean): MarkingView {
  return {
    state: "ready",
    detailed,
    band: 6.5,
    tasks: [marked(1, [6, 6, 6, 6], detailed), marked(2, [7, 6.5, 5.5, 7], detailed)],
  };
}

const PLUS_SHOWN: WritingShown = { target: 7, comesWith: { marking: null, details: "Max" } };

beforeEach(() => {
  lessMotion();
  refresh.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("while the Marking is being prepared (story 131)", () => {
  it("says so, shows the Student's text, and asks the server again by itself", () => {
    vi.useFakeTimers();
    render(<WritingResultView result={BASE} shown={PLUS_SHOWN} />);
    expect(screen.getByRole("status")).toHaveTextContent(MARKING.preparingTag);
    expect(screen.getByText(MARKING.preparingLine)).toBeInTheDocument();
    expect(screen.getByText(/Your two answers are being marked/)).toBeInTheDocument();
    expect(screen.getByText("Task 1, saved")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: MARKING.coming })).toBeInTheDocument();
    expect(screen.getByText("My answer to task 1.")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Estimated Writing band/)).not.toBeInTheDocument();
  });
});

describe("when the Marking is late or failed (story 133)", () => {
  it("says it is taking longer, that nothing is lost, and offers the way to Results", () => {
    render(
      <WritingResultView result={{ ...BASE, marking: { state: "delayed" } }} shown={PLUS_SHOWN} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(MARKING.delayedTag);
    expect(screen.getByText(/Nothing you wrote is lost/)).toBeInTheDocument();
    expect(screen.getByText(MARKING.queued)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: MARKING.goResults })).toHaveAttribute(
      "href",
      "/results",
    );
  });
});

describe("a ready Marking on Plus (stories 128, 129, 135 and 274)", () => {
  function renderPlus(): void {
    render(<WritingResultView result={{ ...BASE, marking: ready(false) }} shown={PLUS_SHOWN} />);
  }

  it("shows the estimated Writing band, labelled an estimate, against the target", () => {
    renderPlus();
    expect(screen.getByLabelText("Estimated Writing band 6.5")).toBeInTheDocument();
    expect(screen.getByText("An estimate, not an official IELTS score.")).toBeInTheDocument();
    expect(
      screen.getByText("Half a band from your target of 7.0. The marks are in Lexical Resource."),
    ).toBeInTheDocument();
    expect(screen.getByText("Task 2 band · 270 words")).toBeInTheDocument();
    expect(screen.getByText(MARKING.averageNote)).toBeInTheDocument();
  });

  it("shows each task's four Criteria as boxes, each with its band and the counted facts", () => {
    renderPlus();
    const second = screen.getByRole("region", { name: "Task 2" });
    const boxes = NAMES[2].map((name) => within(second).getByRole("region", { name }));
    expect(boxes).toHaveLength(4);
    expect(within(boxes[0] ?? second).getByLabelText("Estimated band 7.0")).toBeInTheDocument();
    expect(within(boxes[0] ?? second).getByText("270 words of 250 asked")).toBeInTheDocument();
    expect(
      within(boxes[2] ?? second).getByRole("img", { name: "Band 5.5 of 9" }),
    ).toBeInTheDocument();
    expect(within(second).getAllByText("6.5")).toHaveLength(2);
    expect(within(second).getByText(MARKING.taskStamp)).toBeInTheDocument();
  });

  it("wraps what went wrong, with the Tier it comes with, and shows no comments", () => {
    renderPlus();
    expect(
      screen.getAllByRole("link", { name: /What went wrong under each Criterion/ }),
    ).toHaveLength(2);
    expect(screen.getByRole("link", { name: "See Max" })).toHaveAttribute("href", "/tiers");
    expect(screen.queryByText(MARKING.wentWell)).not.toBeInTheDocument();
  });

  it("still shows the texts and the Model Answer, never an AI-written answer", () => {
    renderPlus();
    const first = screen.getByRole("region", { name: "Task 1" });
    expect(within(first).getByText("My answer to task 1.")).toBeInTheDocument();
    expect(within(first).getByText("The Model Answer to task 1.")).toBeInTheDocument();
    expect(screen.queryByText(/rewritten|better answer/i)).not.toBeInTheDocument();
  });
});

describe("a ready Marking on Max (story 130)", () => {
  it("shows under each Criterion what went well and wrong, with a quote, and nothing locked", () => {
    const shown: WritingShown = { target: null, comesWith: { marking: null, details: null } };
    render(
      <WritingResultView
        result={{ ...BASE, marking: ready(true), locked: { marking: false, detailed: false } }}
        shown={shown}
      />,
    );
    const box = within(screen.getByRole("region", { name: "Task 2" })).getByRole("region", {
      name: "Lexical Resource",
    });
    expect(within(box).getByText("Lexical Resource went well.")).toBeInTheDocument();
    expect(within(box).getByText("Lexical Resource could be better.")).toBeInTheDocument();
    expect(within(box).getByText("“both has advantage”")).toBeInTheDocument();
    expect(within(box).getAllByText(MARKING.fromText)).toHaveLength(2);
    expect(screen.queryByRole("link", { name: /See / })).not.toBeInTheDocument();
    expect(screen.getByText("Your lowest Criterion here: Lexical Resource.")).toBeInTheDocument();
  });

  it.each(HOSTILE_STRINGS)("shows a quote %s as text", (quote) => {
    const view = ready(true);
    if (view.state !== "ready") throw new Error("not ready");
    const [first] = view.tasks;
    if (first === undefined) throw new Error("no task");
    const changed = first.criteria.map((item) => ({ ...item, wentWrong: [{ text: "x", quote }] }));
    const { container } = render(
      <WritingResultView
        result={{ ...BASE, marking: { ...view, tasks: [{ ...first, criteria: changed }] } }}
      />,
    );
    expect(screen.getAllByText(`“${quote}”`).length).toBeGreaterThan(0);
    expect(container.querySelector("script, img[onerror], style")).toBeNull();
  });
});

describe("a Marking checked twice, or a band an Admin changed (story 134)", () => {
  function withTask2(change: Partial<TaskMarking>): MarkingView {
    const view = ready(false);
    if (view.state !== "ready") throw new Error("not ready");
    const [first, second] = view.tasks;
    if (first === undefined || second === undefined) throw new Error("no task");
    return { ...view, tasks: [first, { ...second, ...change }] };
  }

  it("says at most “Checked twice”, calmly, on each task marked by the AI Provider", () => {
    render(<WritingResultView result={{ ...BASE, marking: withTask2({}) }} shown={PLUS_SHOWN} />);
    expect(screen.getAllByText(MARKING.checkedTwice)).toHaveLength(2);
    expect(screen.queryByText(/flag|third|disagree|review/i)).not.toBeInTheDocument();
  });

  it("says nothing of it on a task given its band without the AI Provider", () => {
    render(
      <WritingResultView
        result={{ ...BASE, marking: withTask2({ checked: false }) }}
        shown={PLUS_SHOWN}
      />,
    );
    expect(screen.getAllByText(MARKING.checkedTwice)).toHaveLength(1);
  });

  it("shows the new band, the band before and the Admin's reason as text", () => {
    const reason = "Lexical Resource reads closer to 7.0 <b>really</b>.";
    const change = { from: 6.5, to: 7, reason, at: new Date("2026-12-11T05:00:00Z") };
    render(
      <WritingResultView
        result={{ ...BASE, marking: withTask2({ band: 7, change }) }}
        shown={PLUS_SHOWN}
      />,
    );
    const second = screen.getByRole("region", { name: "Task 2" });
    expect(within(second).getByText(bandChangedWords(change))).toBeInTheDocument();
    expect(within(second).getByText(reason)).toBeInTheDocument();
    expect(document.querySelector("b")?.textContent).not.toBe("really");
  });
});

describe("a task at the floor", () => {
  it("says why every Criterion has the floor's band", () => {
    const view = ready(false);
    if (view.state !== "ready") throw new Error("not ready");
    const floor = "Nothing was written for this task, so every Criterion is band 0.";
    const tasks = view.tasks.map((item) => ({ ...item, floor }));
    render(
      <WritingResultView result={{ ...BASE, marking: { ...view, tasks } }} shown={PLUS_SHOWN} />,
    );
    expect(screen.getAllByText(floor)).toHaveLength(2);
  });
});

describe("a Module Mock whose Tier has no Writing Marking", () => {
  it("wraps the band and the Marking with the Tiers they come with, and keeps the Model Answers", () => {
    const shown: WritingShown = { target: 7, comesWith: { marking: "Plus", details: "Max" } };
    render(
      <WritingResultView
        result={{ ...BASE, marking: null, locked: { marking: true, detailed: true } }}
        shown={shown}
      />,
    );
    expect(screen.getByText("?.?")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "AI Marking comes with Plus" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: MARKING.wouldShow })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /A Band Score for each Criterion/ })).toHaveTextContent(
      "with Plus",
    );
    expect(screen.getByRole("link", { name: /What went wrong in your answer/ })).toHaveTextContent(
      "with Max",
    );
    expect(screen.getByText(MARKING.modelOnEveryTier)).toBeInTheDocument();
    expect(screen.getByText("The Model Answer to task 2.")).toBeInTheDocument();
  });
});
