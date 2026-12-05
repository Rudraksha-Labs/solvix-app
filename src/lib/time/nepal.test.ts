import {
  dateWords,
  shortDayWords,
  dayMonthWords,
  nepalDate,
  nepalDaysBetween,
  nepalMonth,
  nepalMonthStart,
  nextNepalMonthStart,
  whenWords,
} from "./index";

describe("the calendar month in Nepal time (decision 15)", () => {
  it("turns at midnight in Kathmandu, 18:15 UTC the day before", () => {
    expect(nepalMonth(new Date("2026-11-30T18:14:59Z"))).toBe("2026-11");
    expect(nepalMonth(new Date("2026-11-30T18:15:00Z"))).toBe("2026-12");
    expect(nepalMonth(new Date("2026-12-31T18:15:00Z"))).toBe("2027-01");
  });
});

describe("when a thing happened, in words and Nepal time (decision 55)", () => {
  const now = new Date("2026-12-03T06:00:00Z"); // 11:45 in Kathmandu

  it("says today and yesterday with the time", () => {
    expect(whenWords(new Date("2026-12-03T05:20:00Z"), now)).toBe("Today, 11:05");
    expect(whenWords(new Date("2026-12-02T18:15:00Z"), now)).toBe("Today, 00:00");
    expect(whenWords(new Date("2026-12-02T18:14:00Z"), now)).toBe("Yesterday, 23:59");
  });

  it("says the day and month this year, and the year before that", () => {
    expect(whenWords(new Date("2026-12-01T03:00:00Z"), now)).toBe("1 Dec");
    expect(whenWords(new Date("2025-11-28T03:00:00Z"), now)).toBe("28 Nov 2025");
  });
});

describe("the calendar day in Nepal time (ticket 12)", () => {
  it("turns at midnight in Kathmandu, as a date an input understands", () => {
    expect(nepalDate(new Date("2026-12-02T18:14:59Z"))).toBe("2026-12-02");
    expect(nepalDate(new Date("2026-12-02T18:15:00Z"))).toBe("2026-12-03");
  });

  it("says the day, month and year", () => {
    expect(dateWords(new Date("2026-11-12T03:00:00Z"))).toBe("12 Nov 2026");
    expect(dateWords(new Date("2026-11-11T18:20:00Z"))).toBe("12 Nov 2026");
  });

  it("says the day and the short month for a chart (ticket 36)", () => {
    expect(shortDayWords(new Date("2026-11-11T18:20:00Z"))).toBe("12 Nov");
  });
});

describe("when this calendar month began in Nepal time (ticket 32: this month's Markings)", () => {
  it("is midnight in Kathmandu on the first of this month", () => {
    expect(nepalMonthStart(new Date("2026-12-10T06:00:00Z"))).toEqual(
      new Date("2026-11-30T18:15:00Z"),
    );
    expect(nepalMonthStart(new Date("2026-11-30T18:15:00Z"))).toEqual(
      new Date("2026-11-30T18:15:00Z"),
    );
    expect(nepalMonthStart(new Date("2026-11-30T18:14:59Z"))).toEqual(
      new Date("2026-10-31T18:15:00Z"),
    );
    expect(nepalMonthStart(new Date("2027-01-05T00:00:00Z"))).toEqual(
      new Date("2026-12-31T18:15:00Z"),
    );
  });
});

describe("when the next calendar month begins in Nepal time (story 55)", () => {
  it("is midnight in Kathmandu on the first of the next month", () => {
    expect(nextNepalMonthStart(new Date("2026-12-10T06:00:00Z"))).toEqual(
      new Date("2026-12-31T18:15:00Z"),
    );
    expect(nextNepalMonthStart(new Date("2026-11-30T18:15:00Z"))).toEqual(
      new Date("2026-12-31T18:15:00Z"),
    );
    expect(nextNepalMonthStart(new Date("2026-11-30T18:14:59Z"))).toEqual(
      new Date("2026-11-30T18:15:00Z"),
    );
    expect(nextNepalMonthStart(new Date("2027-01-31T18:14:00Z"))).toEqual(
      new Date("2027-01-31T18:15:00Z"),
    );
  });

  it("says the day and the month in full, as the allowance panel does", () => {
    expect(dayMonthWords(new Date("2026-12-31T18:15:00Z"))).toBe("1 January");
    expect(dayMonthWords(new Date("2026-11-30T18:15:00Z"))).toBe("1 December");
  });
});

describe("whole calendar days between two moments in Nepal time (ticket 15)", () => {
  it("counts days on the calendar, not hours", () => {
    const morning = new Date("2026-12-03T04:00:00Z");
    expect(nepalDaysBetween(morning, new Date("2026-12-06T04:00:00Z"))).toBe(3);
    expect(nepalDaysBetween(morning, new Date("2026-12-03T18:14:00Z"))).toBe(0);
    expect(nepalDaysBetween(morning, new Date("2026-12-03T18:15:00Z"))).toBe(1);
    expect(
      nepalDaysBetween(new Date("2026-12-31T12:00:00Z"), new Date("2027-01-01T00:00:00Z")),
    ).toBe(1);
    expect(nepalDaysBetween(new Date("2026-12-06T04:00:00Z"), morning)).toBe(-3);
  });
});
