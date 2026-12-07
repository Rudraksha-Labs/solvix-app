import {
  accountWords,
  countWords,
  csvDoneWords,
  daysLeftWords,
  idFilters,
  linkPillWords,
  linkWords,
  studentsCsvRows,
  type CoverFact,
  type LinkFact,
  type StudentRowShown,
} from "./list-words";
import type { TierFilter } from "@/lib/forms/students";

// Ticket 40 (stories 182, 183 and 192): which Students the filters keep, what a row says, and the
// CSV's rows.

const NOW = new Date("2026-12-05T06:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const HIMAL = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
const LAKE = "1b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";

const covers = new Map<string, CoverFact>([
  ["plus", { rank: 1, trial: false, endsAt: NOW }],
  ["max", { rank: 2, trial: false, endsAt: NOW }],
  ["trier", { rank: 1, trial: true, endsAt: NOW }],
]);
const links = new Map<string, LinkFact>([
  ["plus", { consultancyId: HIMAL, consultancy: "Himal", state: "approved" }],
  ["trier", { consultancyId: HIMAL, consultancy: "Himal", state: "waiting" }],
  ["max", { consultancyId: LAKE, consultancy: "Lakeview", state: "approved" }],
]);
const filter = (tier: TierFilter, consultancy: string) =>
  idFilters({ tier, consultancy }, covers, links);

describe("the filters (story 183)", () => {
  it("keep everyone when nothing is chosen", () => {
    expect(filter("all", "all")).toEqual({ include: null, exclude: null });
  });

  it("keep one paid Tier, not on a Trial; or those on a Trial", () => {
    expect(filter("1", "all")).toEqual({ include: ["plus"], exclude: null });
    expect(filter("2", "all")).toEqual({ include: ["max"], exclude: null });
    expect(filter("trial", "all")).toEqual({ include: ["trier"], exclude: null });
  });

  it("keep every paid Tier at once, not those on a Trial (the Overview's With Premium)", () => {
    expect(filter("premium", "all")).toEqual({ include: ["plus", "max"], exclude: null });
  });

  it("find the free Tier by leaving out everyone covered", () => {
    expect(filter("0", "all")).toEqual({ include: null, exclude: ["plus", "max", "trier"] });
  });

  it("find a Consultancy's Students, waiting ones included, or those with none", () => {
    expect(filter("all", HIMAL)).toEqual({ include: ["plus", "trier"], exclude: null });
    expect(filter("all", "none")).toEqual({ include: null, exclude: ["plus", "trier", "max"] });
  });

  it("need both filters to hold", () => {
    expect(filter("trial", HIMAL)).toEqual({ include: ["trier"], exclude: null });
    expect(filter("2", HIMAL)).toEqual({ include: [], exclude: null });
    expect(filter("0", "none").exclude).toHaveLength(6);
    expect(filter("1", "none")).toEqual({
      include: ["plus"],
      exclude: ["plus", "trier", "max"],
    });
  });
});

describe("what a row says (story 182)", () => {
  it("counts the days left, and says the state of the link and the account in words", () => {
    expect(daysLeftWords(new Date(NOW.getTime() + 2 * DAY), NOW)).toBe("2 days left");
    expect(daysLeftWords(new Date(NOW.getTime() + DAY), NOW)).toBe("1 day left");
    expect(daysLeftWords(NOW, NOW)).toBe("Ends today");
    expect(linkWords(null)).toBe("None");
    expect(linkWords({ consultancyId: HIMAL, consultancy: "Himal", state: "waiting" })).toBe(
      "Waiting for approval",
    );
    expect(linkWords({ consultancyId: HIMAL, consultancy: "Himal", state: "approved" })).toBe(
      "Linked",
    );
    // In the table the pill is short, so the row stays on one line; the full words are its label.
    expect(linkPillWords({ consultancyId: HIMAL, consultancy: "Himal", state: "waiting" })).toBe(
      "Waiting",
    );
    expect(linkPillWords({ consultancyId: HIMAL, consultancy: "Himal", state: "approved" })).toBe(
      "Linked",
    );
    expect(accountWords(true)).toBe("Active");
    expect(accountWords(false)).toBe("Deactivated");
  });

  it("says which Students of how many are shown", () => {
    expect(countWords({ total: 0, page: 1, perPage: 25 })).toBe("No Students match.");
    expect(countWords({ total: 1, page: 1, perPage: 25 })).toBe("Showing 1–1 of 1 Student");
    expect(countWords({ total: 60, page: 3, perPage: 25 })).toBe("Showing 51–60 of 60 Students");
  });
});

describe("the CSV (story 192)", () => {
  const base: StudentRowShown = {
    id: "a",
    name: "=Sita",
    email: "sita@example.com",
    joinedAt: new Date("2026-11-02T06:00:00Z"),
    active: true,
    tier: { name: "Plus", rank: 1, trial: true },
    endsAt: new Date(NOW.getTime() + 2 * DAY),
    link: { consultancyId: HIMAL, consultancy: "Himal", state: "approved" },
    attempts: 4,
  };

  it("has a head row and one row per Student in words", () => {
    const paying = { ...base, tier: { ...base.tier, trial: false }, active: false, link: null };
    expect(studentsCsvRows([base, paying], NOW)).toEqual([
      [
        ...["Name", "Email", "Tier", "Trial", "Premium Period ends", "Consultancy"],
        ...["Consultancy Link", "Joined", "Account", "Attempts"],
      ],
      [
        ...["=Sita", "sita@example.com", "Plus", "Trial, 2 days left", "", "Himal", "Linked"],
        ...["2 Nov 2026", "Active", "4"],
      ],
      [
        ...["=Sita", "sita@example.com", "Plus", "", "7 Dec 2026", "", "None"],
        ...["2 Nov 2026", "Deactivated", "4"],
      ],
    ]);
  });

  it("says what was downloaded", () => {
    expect(csvDoneWords("solvix-students.csv", 1)).toBe(
      "solvix-students.csv downloaded: 1 Student.",
    );
    expect(csvDoneWords("solvix-students.csv", 3)).toBe(
      "solvix-students.csv downloaded: 3 Students.",
    );
  });
});
