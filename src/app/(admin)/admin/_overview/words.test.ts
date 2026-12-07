import {
  CALM_LINE,
  figureLabel,
  overviewFigures,
  plural,
  TODAY_MAX,
  todayItems,
  type OverviewFacts,
} from "./words";

// Ticket 43 (stories 180 and 181; decision 128): the Overview's figures and its one "Needs you
// today" list, in words.

const QUIET: OverviewFacts = {
  students: 340,
  premium: 61,
  trial: 12,
  publishedTests: 48,
  requests: { count: 0, oldest: null },
  links: { count: 0, oldest: null },
  marking: { failed: 0, flagged: 0, oldestFailed: null, oldestFlagged: null },
  unplayable: [],
  ending: [],
  tickets: { count: 0, oldest: null },
};

const at = (day: number): Date => new Date(Date.UTC(2026, 11, day, 6));

const BUSY: OverviewFacts = {
  ...QUIET,
  requests: {
    count: 3,
    oldest: { id: "req-1", name: "Sita Rai", tier: "Max", sentAt: at(3) },
  },
  links: { count: 1, oldest: { name: "Ram Thapa", consultancy: "Himal Study Abroad" } },
  marking: {
    failed: 1,
    flagged: 2,
    oldestFailed: { name: "Hari KC", title: "Academic Writing 1" },
    oldestFlagged: { name: "Gita Lama", title: "Academic Writing 2" },
  },
  unplayable: [
    {
      testId: "test-9",
      title: "Listening 9",
      problems: ["Part 2: the YouTube video is private or removed"],
    },
  ],
  ending: [{ studentId: "stu-1", name: "Mina Gurung", endsAt: at(9) }],
  tickets: { count: 2, oldest: { number: 1041, name: "Kabita Magar", title: "Timer jumped" } },
};

describe("the figures (story 180)", () => {
  it("are the seven figures in order, each opening its list", () => {
    expect(overviewFigures(BUSY).map((f) => [f.label, f.value, f.href, f.needs])).toEqual([
      ["Students", 340, "/admin/students", false],
      ["With Premium", 61, "/admin/students?tier=premium", false],
      ["On a Trial", 12, "/admin/students?tier=trial", false],
      ["Premium Requests waiting", 3, "/admin/requests", true],
      ["Published Tests", 48, "/admin/tests?state=published", false],
      ["Failed Markings", 1, "/admin/marking", true],
      ["Open tickets", 2, "/admin/support", true],
    ]);
  });

  it("say in words when one needs an Admin, and not when it is zero", () => {
    const [, , , requests] = overviewFigures(BUSY);
    const [, , , none] = overviewFigures(QUIET);
    const [students] = overviewFigures(BUSY);
    expect(requests && figureLabel(requests)).toBe("Premium Requests waiting: 3, needs you. Open");
    expect(none && figureLabel(none)).toBe("Premium Requests waiting: 0. Open");
    expect(students && figureLabel(students)).toBe("Students: 340. Open");
  });
});

describe("needs you today (story 181)", () => {
  it("lists what waits, most urgent first, each with one way in", () => {
    expect(todayItems(BUSY)).toEqual([
      {
        icon: "requests",
        title: "3 Premium Requests waiting",
        line: "Oldest: Sita Rai, Max, sent 3 Dec 2026",
        href: "/admin/requests?open=req-1",
        go: "Review",
      },
      {
        icon: "links",
        title: "1 Consultancy link waiting",
        line: "Oldest: Ram Thapa, Himal Study Abroad",
        href: "/admin/links",
        go: "Review",
      },
      {
        icon: "marking",
        title: "1 failed Marking, 2 flagged Markings to read",
        line: "Failed: Hari KC, Academic Writing 1",
        href: "/admin/marking",
        go: "Open",
      },
      {
        icon: "recording",
        title: "1 Listening Test cannot be played",
        line: "Listening 9, part 2: the YouTube video is private or removed",
        href: "/admin/tests/test-9",
        go: "Fix",
      },
      {
        icon: "ending",
        title: "1 Premium Period ending this week",
        line: "Mina Gurung, 9 Dec 2026",
        href: "/admin/students/stu-1",
        go: "See",
      },
      {
        icon: "support",
        title: "2 open support tickets",
        line: "Oldest: ST-1041, Kabita Magar, “Timer jumped”",
        href: "/admin/support?open=ST-1041",
        go: "Answer",
      },
    ]);
    expect(todayItems(BUSY).length).toBeLessThanOrEqual(TODAY_MAX);
  });

  it("is empty when nothing waits, so the page shows its calm line", () => {
    expect(todayItems(QUIET)).toEqual([]);
    expect(CALM_LINE).toBe("Nothing needs an Admin right now.");
  });

  it("names a flagged Marking when none failed", () => {
    const facts = {
      ...QUIET,
      marking: { ...BUSY.marking, failed: 0, oldestFailed: null },
    };
    expect(todayItems(facts)).toEqual([
      expect.objectContaining({
        title: "2 flagged Markings to read",
        line: "Gita Lama, Academic Writing 2",
      }),
    ]);
  });

  it("names three Premium Periods ending, then how many more, and opens the Students list", () => {
    const ending = [5, 6, 7, 8, 9].map((day) => ({
      studentId: `s${String(day)}`,
      name: `Student ${String(day)}`,
      endsAt: at(day),
    }));
    expect(todayItems({ ...QUIET, ending })).toEqual([
      {
        icon: "ending",
        title: "5 Premium Periods ending this week",
        line: "Student 5, 5 Dec 2026; Student 6, 6 Dec 2026; Student 7, 7 Dec 2026; and 2 more",
        href: "/admin/students",
        go: "See",
      },
    ]);
  });

  it("names a Listening Test with no reason given by its title alone", () => {
    const facts = { ...QUIET, unplayable: [{ testId: "t", title: "Listening 2", problems: [] }] };
    expect(todayItems(facts)[0]?.line).toBe("Listening 2");
  });

  it("keeps people's text as it is: the page escapes it", () => {
    const facts = {
      ...QUIET,
      links: { count: 1, oldest: { name: "<b>Ram</b>", consultancy: "A & B" } },
    };
    expect(todayItems(facts)[0]?.line).toBe("Oldest: <b>Ram</b>, A & B");
  });
});

describe("plural", () => {
  it("adds an s for any number but one", () => {
    expect([0, 1, 2].map((n) => plural(n, "ticket"))).toEqual([
      "0 tickets",
      "1 ticket",
      "2 tickets",
    ]);
  });
});
