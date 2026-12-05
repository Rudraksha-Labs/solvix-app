import { fireEvent, render, screen, within } from "@testing-library/react";

import { NO_FILTER, type ProgressFilter } from "@/lib/forms/progress";
import type { ProgressReport } from "@/modules/progress";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { ProgressView } from "./progress-view";

// Ticket 36 (stories 141 to 149; prototype: Progress): the Goal first, where each Module stands
// and how the Student got here in charts with labelled points, a table view and a sentence each;
// filters that are the page's address and say what is set; Basic with its Express Mock scores and
// the band charts locked; and an inviting empty page.

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../settings/actions", () => ({ saveMyGoal: vi.fn() }));

const day = (iso: string) => new Date(`${iso}T06:00:00Z`);
const TEST = { id: "t-2", title: "River ports", module: "reading", kind: "module" } as const;

const BANDS: ProgressReport = {
  ...{ filter: NO_FILTER, empty: false, bands: true, tierName: "Plus", bandComesWith: "Plus" },
  goal: { targetBand: 7, examDate: "2027-01-24", daysLeft: 53 },
  overall: { band: 6.5, modules: ["reading", "writing"] },
  standing: [
    { module: "reading", start: 6, now: 7, mocks: 2 },
    { module: "writing", start: 6, now: 6, mocks: 1 },
  ],
  points: [
    { attemptId: "a1", title: "Market towns", module: "reading", at: day("2026-11-17"), band: 6 },
    { attemptId: "a2", title: "Coastal paths", module: "writing", at: day("2026-11-24"), band: 6 },
    { attemptId: "a3", title: "River ports", module: "reading", at: day("2026-11-29"), band: 7 },
  ],
  weeks: [
    { start: "2026-11-16", express: 1, module: 1 },
    { start: "2026-11-23", express: 0, module: 2 },
  ],
  types: [
    { module: "reading", type: "matching_headings", right: 12, total: 21 },
    { module: "reading", type: "multiple_choice", right: 30, total: 33 },
  ],
  criteria: [6.5, 6.5, 6, 5.5],
  totals: {
    ...{ tests: 4, express: 1, module: 3, minutes: 330, days: 4, allRight: 0 },
    best: { band: 7, module: "reading" },
  },
  scores: [],
  next: [
    {
      step: { module: "writing", now: 6, gap: 1, weakest: null, lowestCriterion: 3 },
      test: {
        ...TEST,
        id: "t-w",
        title: "Coastal paths",
        module: "writing",
        minutes: 60,
        size: "2 tasks",
      },
    },
  ],
  firstMock: null,
};

const BASIC: ProgressReport = {
  ...BANDS,
  ...{ bands: false, tierName: "Basic", overall: null, standing: [], points: [], types: [] },
  criteria: null,
  totals: { ...BANDS.totals, tests: 3, express: 3, module: 0, best: null, allRight: 1 },
  scores: [
    {
      attemptId: "e1",
      title: "Rooftop gardens",
      module: "reading",
      at: day("2026-11-24"),
      figure: { right: 3, total: 5 },
    },
    {
      attemptId: "e2",
      title: "Two rivers",
      module: "writing",
      at: day("2026-11-30"),
      figure: null,
    },
  ],
  next: [
    {
      step: { module: "reading", now: null, gap: null, weakest: null, lowestCriterion: null },
      test: { ...TEST, kind: "express", minutes: 5, size: "5 questions" },
    },
  ],
};

const EMPTY: ProgressReport = {
  ...BASIC,
  ...{
    empty: true,
    goal: { targetBand: null, examDate: null, daysLeft: null },
    scores: [],
    weeks: [],
  },
  firstMock: {
    ...TEST,
    id: "t-first",
    title: "Rooftop gardens",
    kind: "express",
    minutes: 5,
    size: "5 questions",
  },
};

const card = (name: string | RegExp) => within(screen.getByRole("region", { name }));

describe("Progress with Band Scores (ticket 36)", () => {
  it("puts the Goal first, with the days left and the overall estimate now", () => {
    render(<ProgressView report={BANDS} />);
    expect(screen.getByRole("heading", { level: 1, name: "Progress" })).toBeInTheDocument();
    const goal = card("Band 7.0 by 24 Jan 2027");
    expect(goal.getByText("53 days to your exam")).toBeInTheDocument();
    expect(goal.getByText("overall now, estimate")).toBeInTheDocument();
    expect(
      goal.getByText("Half a band from here to there, and 53 days to do it."),
    ).toBeInTheDocument();
    expect(
      goal.getByRole("img", { name: /You are at 6.5. Your target is 7.0./ }),
    ).toBeInTheDocument();
    expect(goal.getByText("Change my goal")).toBeInTheDocument();
  });

  it("says once, clearly, that every band on the page is an estimate", () => {
    render(<ProgressView report={BANDS} />);
    expect(screen.getAllByText(/Every Band Score on this page is an estimate/)).toHaveLength(1);
  });

  it("draws where each Module stands, with Speaking coming soon and a sentence to read", () => {
    render(<ProgressView report={BANDS} />);
    const stand = card("Where you stand");
    expect(
      stand.getByRole("img", {
        name: /Reading: started at 6.0, now 7.0 \(estimate\). Target 7.0. Target reached./,
      }),
    ).toBeInTheDocument();
    expect(stand.getByText("Coming soon")).toBeInTheDocument();
    expect(
      stand.getByText(
        "Reading is at 7.0, up from 6.0, at the target. Writing is at 6.0, 1.0 below the target. Speaking is coming soon.",
      ),
    ).toBeInTheDocument();
  });

  it("marks each mock on the line chart with its Test and band, shown on focus and press", () => {
    render(<ProgressView report={BANDS} />);
    const bands = card("Bands over time");
    expect(bands.getByText("Target 7.0", { selector: "text" })).toBeInTheDocument();
    const point = bands.getByRole("img", {
      name: "Reading: River ports, 29 Nov. Band 7.0 (estimate)",
    });
    expect(point).toHaveAttribute("tabindex", "0");
    fireEvent.focus(point);
    expect(bands.getByRole("status")).toHaveTextContent(
      "Reading: River ports, 29 Nov. Band 7.0 (estimate)",
    );
    fireEvent.blur(point);
    expect(bands.queryByRole("status")).toBeNull();
    fireEvent.click(bands.getByRole("img", { name: /Writing: Coastal paths/ }));
    expect(bands.getByRole("status")).toHaveTextContent("Writing: Coastal paths");
    expect(
      bands.getByText(/Reading rose from 6.0 to 7.0 over 2 Module Mocks \(17 Nov to 29 Nov\)/),
    ).toBeInTheDocument();
  });

  it("shows any chart as a table, and back", () => {
    render(<ProgressView report={BANDS} />);
    const bands = card("Bands over time");
    fireEvent.click(bands.getByRole("button", { name: "Show as a table" }));
    expect(bands.getByRole("button", { name: "Show as a chart" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const rows = bands.getAllByRole("row").map((row) => row.textContent);
    expect(rows).toEqual([
      "DateModuleTestBand (estimate)",
      "17 NovReadingMarket towns6.0",
      "24 NovWritingCoastal paths6.0",
      "29 NovReadingRiver ports7.0",
    ]);
    fireEvent.click(bands.getByRole("button", { name: "Show as a chart" }));
    expect(bands.queryByRole("table")).toBeNull();
  });

  it("stacks the tests of each week, and lists Question Types weakest first with counts", () => {
    render(<ProgressView report={BANDS} />);
    const weeks = card("Tests done each week");
    expect(
      weeks.getByRole("img", { name: "Week of 16 Nov: 1 Express Mock, 1 Module Mock" }),
    ).toBeInTheDocument();
    expect(
      weeks.getByText("4 tests over 2 weeks, busiest in the week of 16 Nov."),
    ).toBeInTheDocument();
    const types = card("Question Types, weakest first");
    expect(types.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Matching Headings Reading12 of 21",
      "Multiple Choice Reading30 of 33",
    ]);
    expect(types.getByRole("img", { name: "57 percent correct" })).toBeInTheDocument();
  });

  it("shows the four Writing Criteria, the totals and what to do next with a link to a Test", () => {
    render(<ProgressView report={BANDS} />);
    const criteria = card("Writing Criteria");
    expect(criteria.getByText("Grammatical Range and Accuracy")).toBeInTheDocument();
    expect(criteria.getByText(/Lowest: Grammatical Range and Accuracy/)).toBeInTheDocument();
    expect(card("Totals").getByText("7.0 in Reading")).toBeInTheDocument();
    expect(card("Totals").getByText("3")).toBeInTheDocument();
    const next = card("What to do next").getByRole("link");
    expect(next).toHaveAttribute("href", "/tests/t-w");
    expect(next).toHaveTextContent(
      "One band to go in Writing. Grammatical Range and Accuracy is your lowest Criterion.",
    );
  });

  it("shows a Test's title as text, never as markup", () => {
    for (const title of HOSTILE_STRINGS.slice(0, 3)) {
      const report = { ...BANDS, points: BANDS.points.map((point) => ({ ...point, title })) };
      const { container, unmount } = render(<ProgressView report={report} />);
      expect(container.querySelector("script, img, style")).toBeNull();
      unmount();
    }
  });
});

describe("the filters (ticket 36)", () => {
  const filter: ProgressFilter = { module: "reading", kind: "module", period: "7" };

  it("say what is set, keep the others in each Module's address, and clear", () => {
    render(<ProgressView report={{ ...BANDS, filter }} />);
    const filters = within(screen.getByRole("group", { name: "Filters" }));
    expect(filters.getByText(/Showing: Reading, Module Mocks, last 7 days\./)).toBeInTheDocument();
    expect(filters.getByRole("link", { name: "Writing" })).toHaveAttribute(
      "href",
      "/progress?module=writing&kind=module&period=7",
    );
    expect(filters.getByRole("link", { name: "Reading" })).toHaveAttribute("aria-current", "page");
    expect(filters.getByRole("link", { name: "Clear filters" })).toHaveAttribute(
      "href",
      "/progress",
    );
  });

  it("go to the address of the kind and period chosen", () => {
    render(<ProgressView report={BANDS} />);
    expect(screen.getByText("Showing everything.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Kind of mock"), { target: { value: "express" } });
    expect(router.push).toHaveBeenCalledWith("/progress?kind=express", { scroll: false });
    fireEvent.change(screen.getByLabelText("Period"), { target: { value: "30" } });
    expect(router.push).toHaveBeenLastCalledWith("/progress?period=30", { scroll: false });
  });

  it("turn an empty chart into words and an offer to clear them", () => {
    const report = {
      ...BANDS,
      filter: { ...NO_FILTER, kind: "express" as const },
      points: [],
      standing: [],
    };
    render(<ProgressView report={report} />);
    const bands = card("Bands over time");
    expect(bands.getByText(/An Express Mock gives a score, not a Band Score/)).toBeInTheDocument();
    expect(bands.getByRole("link", { name: "Clear filters" })).toHaveAttribute("href", "/progress");
  });
});

describe("Progress on Basic (ticket 36)", () => {
  it("shows the Express Mock scores and totals, with the band charts locked and what Plus shows", () => {
    const { container } = render(<ProgressView report={BASIC} />);
    expect(screen.queryByText(/Every Band Score on this page/)).toBeNull();
    expect(screen.queryByLabelText("Kind of mock")).toBeNull();
    const scores = card("Express Mock scores");
    expect(scores.getByRole("img", { name: "Reading, 24 Nov: 3 of 5" })).toBeInTheDocument();
    expect(
      scores.getByRole("img", { name: "Writing, 30 Nov: Model Answer shown, no score" }),
    ).toBeInTheDocument();
    expect(card("Totals").getByText("with every answer right")).toBeInTheDocument();
    expect(card("Totals").getByText(/On Basic you take Express Mocks/)).toBeInTheDocument();
    const locks = card("With Plus, this page also shows");
    expect(locks.getByRole("link", { name: "See Plus" })).toHaveAttribute("href", "/tiers");
    expect(screen.getByText("Your overall estimate comes with Plus")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\d\.\d \(estimate\)/);
    expect(card("What to do next").getByRole("link")).toHaveTextContent("Practise Reading");
  });
});

describe("a new Student's Progress (ticket 36)", () => {
  it("invites them to set a Goal and take a first test", () => {
    render(<ProgressView report={EMPTY} />);
    expect(screen.getByText(/It fills in as you take tests/)).toBeInTheDocument();
    const goal = card("Set your goal");
    expect(goal.getByLabelText("Target Band Score")).toBeVisible();
    expect(goal.getByRole("button", { name: "Save my goal" })).toBeInTheDocument();
    expect(
      card("One short test starts the line").getByRole("link", {
        name: /Take my first Express Mock/,
      }),
    ).toHaveAttribute("href", "/tests/t-first");
    expect(
      card("Bands over time").getByText("Your first Module Mock puts the first point here"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Filters" })).toBeNull();
  });
});
