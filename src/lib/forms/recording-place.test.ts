import {
  CHECK_SECONDS,
  checkLeft,
  isChecking,
  placeAfter,
  slotsOf,
  timetableAfter,
} from "./recording-place";

// The recording never stops once started (decision 209): the place some seconds on.

const LENGTHS = [100, 200, 300];

describe("the place some seconds on", () => {
  it.each([
    [{ part: 0, seconds: 10 }, 0, { place: { part: 0, seconds: 10 }, ended: false }],
    [{ part: 0, seconds: 10 }, 50, { place: { part: 0, seconds: 60 }, ended: false }],
    [{ part: 0, seconds: 90 }, 30, { place: { part: 1, seconds: 20 }, ended: false }],
    [{ part: 0, seconds: 0 }, 350, { place: { part: 2, seconds: 50 }, ended: false }],
    [{ part: 2, seconds: 290 }, 10, { place: { part: 2, seconds: 300 }, ended: true }],
    [{ part: 0, seconds: 0 }, 99_999, { place: { part: 2, seconds: 300 }, ended: true }],
  ])("from %j, %d seconds on, is %j", (from, extra, now) => {
    expect(placeAfter(LENGTHS, from, extra)).toEqual(now);
  });

  it("never goes back, and takes a time that is not a number as none", () => {
    expect(placeAfter(LENGTHS, { part: 1, seconds: 5 }, -40).place).toEqual({
      part: 1,
      seconds: 5,
    });
    expect(placeAfter(LENGTHS, { part: 1, seconds: 5 }, Number.NaN).place).toEqual({
      part: 1,
      seconds: 5,
    });
  });
});

describe("the timetable: each part, then its 30 seconds of checking time (decision 215)", () => {
  const lengths = [300, 240, 200];
  const start = { part: 0, seconds: 0 };

  it("is in a part while that part plays", () => {
    const now = timetableAfter(lengths, start, 120);
    expect(now).toEqual({ place: { part: 0, seconds: 120 }, ended: false });
    expect(isChecking(lengths, now.place)).toBe(false);
    expect(checkLeft(lengths, now.place)).toBe(0);
  });

  it("is in a part's checking time from its end, for 30 seconds", () => {
    const atEnd = timetableAfter(lengths, start, 300);
    expect(atEnd.place).toEqual({ part: 0, seconds: 300 });
    expect(isChecking(lengths, atEnd.place)).toBe(true);
    expect(checkLeft(lengths, atEnd.place)).toBe(CHECK_SECONDS);
    const later = timetableAfter(lengths, start, 318.4);
    expect(later.place.part).toBe(0);
    expect(checkLeft(lengths, later.place)).toBe(12);
  });

  it("starts the next part when the 30 seconds end", () => {
    expect(timetableAfter(lengths, start, 330)).toEqual({
      place: { part: 1, seconds: 0 },
      ended: false,
    });
    // Part 2: 330 to 570, then its checking time to 600; Part 3 starts at 600.
    expect(timetableAfter(lengths, start, 585).place).toEqual({ part: 1, seconds: 255 });
    expect(timetableAfter(lengths, start, 600).place).toEqual({ part: 2, seconds: 0 });
  });

  it("ends after the last part's checking time, and not before", () => {
    const checking = timetableAfter(lengths, start, 810);
    expect(checking).toEqual({ place: { part: 2, seconds: 210 }, ended: false });
    expect(checkLeft(lengths, checking.place)).toBe(20);
    expect(timetableAfter(lengths, start, 830)).toEqual({
      place: { part: 2, seconds: 230 },
      ended: true,
    });
    expect(timetableAfter(lengths, start, 5000).ended).toBe(true);
  });

  it("counts on from a place inside a checking time", () => {
    expect(timetableAfter(lengths, { part: 0, seconds: 310 }, 25).place).toEqual({
      part: 1,
      seconds: 5,
    });
  });

  it("lasts the parts plus 30 seconds for each", () => {
    expect(slotsOf(lengths)).toEqual([330, 270, 230]);
  });
});
