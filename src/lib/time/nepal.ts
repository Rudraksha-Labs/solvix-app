/**
 * Dates in Nepal time (decisions 15 and 55): the Monthly Allowance counts by the calendar month
 * in Kathmandu, and every date is shown in AD, in Nepal time, whatever the server's own zone.
 */
export const NEPAL_TIME_ZONE = "Asia/Kathmandu";

type Parts = { readonly year: string; readonly month: string; readonly day: string };

const DATE_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: NEPAL_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: NEPAL_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const DAY_MONTH = new Intl.DateTimeFormat("en-GB", {
  timeZone: NEPAL_TIME_ZONE,
  day: "numeric",
  month: "short",
});

const DAY_MONTH_YEAR = new Intl.DateTimeFormat("en-GB", {
  timeZone: NEPAL_TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
});

const DAY_FULL_MONTH = new Intl.DateTimeFormat("en-GB", {
  timeZone: NEPAL_TIME_ZONE,
  day: "numeric",
  month: "long",
});

const DAY_MS = 24 * 60 * 60 * 1000;

/** Kathmandu is 5 hours 45 minutes ahead of UTC all year (Nepal has no summer time). */
const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;

function partsOf(at: Date): Parts {
  const parts = DATE_PARTS.formatToParts(at);
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((item) => item.type === type)?.value ?? "";
  return { year: part("year"), month: part("month"), day: part("day") };
}

function sameDay(a: Parts, b: Parts): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

/** The calendar month in Nepal time, as "2026-12". */
export function nepalMonth(at: Date): string {
  const { year, month } = partsOf(at);
  return `${year}-${month}`;
}

/** The moment this calendar month began in Nepal time: midnight in Kathmandu on the first. */
export function nepalMonthStart(at: Date): Date {
  const { year, month } = partsOf(at);
  return new Date(Date.UTC(Number(year), Number(month) - 1, 1) - NEPAL_OFFSET_MS);
}

/**
 * The moment the next calendar month begins in Nepal time: midnight in Kathmandu on the first,
 * when the Monthly Allowance starts again (story 55).
 */
export function nextNepalMonthStart(at: Date): Date {
  const { year, month } = partsOf(at);
  return new Date(Date.UTC(Number(year), Number(month), 1) - NEPAL_OFFSET_MS);
}

/** The day and the month in full, in Nepal time: "1 January". */
export function dayMonthWords(at: Date): string {
  return DAY_FULL_MONTH.format(at);
}

/** The calendar day in Nepal time, as "2026-12-03" (the form a date field reads and writes). */
export function nepalDate(at: Date): string {
  const { year, month, day } = partsOf(at);
  return `${year}-${month}-${day}`;
}

/** Whole calendar days in Nepal time from one moment's day to another's (negative when earlier). */
export function nepalDaysBetween(from: Date, to: Date): number {
  const day = (at: Date): number => Date.parse(`${nepalDate(at)}T00:00:00Z`);
  return Math.round((day(to) - day(from)) / DAY_MS);
}

/**
 * The same day and time of day in Kathmandu, some calendar months on (a Premium Period's end,
 * ticket 38); a day the month does not have becomes its last day (31 January + 1 is 28 February).
 */
export function addNepalMonths(at: Date, months: number): Date {
  const local = new Date(at.getTime() + NEPAL_OFFSET_MS);
  const month = { year: local.getUTCFullYear(), index: local.getUTCMonth() + months };
  const last = new Date(Date.UTC(month.year, month.index + 1, 0)).getUTCDate();
  const moved = Date.UTC(month.year, month.index, Math.min(local.getUTCDate(), last));
  return new Date(moved + (local.getTime() % DAY_MS) - NEPAL_OFFSET_MS);
}

/** A day in Kathmandu ("2027-02-10", as a date field gives it) at another moment's time of day. */
export function onNepalDate(date: string, timeOf: Date): Date {
  const timeOfDay = (timeOf.getTime() + NEPAL_OFFSET_MS) % DAY_MS;
  return new Date(Date.parse(`${date}T00:00:00Z`) + timeOfDay - NEPAL_OFFSET_MS);
}

/** The day and the short month in Nepal time: "29 Nov" (a chart's dates). */
export function shortDayWords(at: Date): string {
  return DAY_MONTH.format(at);
}

/** The day in Nepal time in words: "12 Nov 2026". */
export function dateWords(at: Date): string {
  return DAY_MONTH_YEAR.format(at);
}

/** "Today, 11:05", "Yesterday, 17:40", "1 Dec", or "28 Nov 2025" for an earlier year. */
export function whenWords(at: Date, now: Date): string {
  const day = partsOf(at);
  if (sameDay(day, partsOf(now))) return `Today, ${TIME.format(at)}`;
  if (sameDay(day, partsOf(new Date(now.getTime() - DAY_MS)))) {
    return `Yesterday, ${TIME.format(at)}`;
  }
  return day.year === partsOf(now).year ? DAY_MONTH.format(at) : DAY_MONTH_YEAR.format(at);
}
