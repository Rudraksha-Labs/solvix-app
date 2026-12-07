import { supportHref, ticketNumber } from "@/lib/forms/support";
import { studentsHref } from "@/lib/forms/students";
import { dateWords } from "@/lib/time";

/**
 * The admin Overview in words (ticket 43; stories 180 and 181; decision 128; prototype: Admin,
 * Overview): first one row of plain figures, each opening its list, those that need action marked
 * when above zero; then one short "Needs you today" list, most urgent first, of only what waits,
 * each with one way in. Pure: the facts come from the modules that own them (`load.ts`).
 */

/** A Student, a Test or a ticket named for the Overview; names are the people's own text. */
export type NamedMarking = { readonly name: string; readonly title: string };

export type OverviewFacts = {
  readonly students: number;
  readonly premium: number;
  readonly trial: number;
  readonly publishedTests: number;
  readonly requests: {
    readonly count: number;
    readonly oldest: {
      readonly id: string;
      readonly name: string;
      readonly tier: string;
      readonly sentAt: Date;
    } | null;
  };
  readonly links: {
    readonly count: number;
    readonly oldest: { readonly name: string; readonly consultancy: string } | null;
  };
  readonly marking: {
    readonly failed: number;
    readonly flagged: number;
    readonly oldestFailed: NamedMarking | null;
    readonly oldestFlagged: NamedMarking | null;
  };
  readonly unplayable: readonly {
    readonly testId: string;
    readonly title: string;
    readonly problems: readonly string[];
  }[];
  readonly ending: readonly {
    readonly studentId: string;
    readonly name: string;
    readonly endsAt: Date;
  }[];
  readonly tickets: {
    readonly count: number;
    readonly oldest: {
      readonly number: number;
      readonly name: string;
      readonly title: string;
    } | null;
  };
};

export type Figure = {
  readonly label: string;
  readonly value: number;
  readonly href: string;
  /** A figure an Admin acts on: marked (not by colour alone) when above zero. */
  readonly needs: boolean;
};

export type TodayIcon = "requests" | "links" | "marking" | "recording" | "ending" | "support";

export type TodayItem = {
  readonly icon: TodayIcon;
  readonly title: string;
  readonly line: string;
  readonly href: string;
  /** The one button's word. */
  readonly go: string;
};

/** At most this many rows in "Needs you today" (design system 13.2). */
export const TODAY_MAX = 6;
/** Students named in the "ending this week" row before "and N more". */
const ENDING_NAMED = 3;

export const CALM_LINE = "Nothing needs an Admin right now.";

/** "1 Premium Request", "3 Premium Requests". */
export function plural(count: number, word: string): string {
  return `${String(count)} ${word}${count === 1 ? "" : "s"}`;
}

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

/** The seven figures, in the prototype's order (story 180). */
export function overviewFigures(facts: OverviewFacts): readonly Figure[] {
  const plain = (label: string, value: number, href: string): Figure => ({
    ...{ label, value, href },
    needs: false,
  });
  return [
    plain("Students", facts.students, studentsHref({})),
    plain("With Premium", facts.premium, studentsHref({ tier: "premium" })),
    plain("On a Trial", facts.trial, studentsHref({ tier: "trial" })),
    {
      label: "Premium Requests waiting",
      value: facts.requests.count,
      href: "/admin/requests",
      needs: true,
    },
    plain("Published Tests", facts.publishedTests, "/admin/tests?state=published"),
    { label: "Failed Markings", value: facts.marking.failed, href: "/admin/marking", needs: true },
    { label: "Open tickets", value: facts.tickets.count, href: supportHref({}), needs: true },
  ];
}

function requestsItem({ requests }: OverviewFacts): TodayItem | null {
  if (requests.count === 0 || requests.oldest === null) return null;
  const { id, name, tier, sentAt } = requests.oldest;
  return {
    ...{ icon: "requests", title: `${plural(requests.count, "Premium Request")} waiting` },
    line: `Oldest: ${name}, ${tier}, sent ${dateWords(sentAt)}`,
    ...{ href: `/admin/requests?open=${id}`, go: "Review" },
  };
}

function linksItem({ links }: OverviewFacts): TodayItem | null {
  if (links.count === 0 || links.oldest === null) return null;
  return {
    ...{ icon: "links", title: `${plural(links.count, "Consultancy link")} waiting` },
    line: `Oldest: ${links.oldest.name}, ${links.oldest.consultancy}`,
    ...{ href: "/admin/links", go: "Review" },
  };
}

function markingItem({ marking }: OverviewFacts): TodayItem | null {
  const parts = [
    marking.failed > 0 ? plural(marking.failed, "failed Marking") : "",
    marking.flagged > 0 ? `${plural(marking.flagged, "flagged Marking")} to read` : "",
  ].filter((part) => part !== "");
  const first = marking.oldestFailed ?? marking.oldestFlagged;
  if (parts.length === 0 || first === null) return null;
  const failed = marking.oldestFailed === null ? "" : "Failed: ";
  return {
    ...{ icon: "marking", title: parts.join(", ") },
    line: `${failed}${first.name}, ${first.title}`,
    ...{ href: "/admin/marking", go: "Open" },
  };
}

function recordingItem({ unplayable }: OverviewFacts): TodayItem | null {
  const [first] = unplayable;
  if (first === undefined) return null;
  const problem = first.problems[0];
  return {
    ...{
      icon: "recording",
      title: `${plural(unplayable.length, "Listening Test")} cannot be played`,
    },
    line: problem === undefined ? first.title : `${first.title}, ${lowerFirst(problem)}`,
    ...{ href: `/admin/tests/${first.testId}`, go: "Fix" },
  };
}

function endingItem({ ending }: OverviewFacts): TodayItem | null {
  const [first] = ending;
  if (first === undefined) return null;
  const named = ending
    .slice(0, ENDING_NAMED)
    .map((item) => `${item.name}, ${dateWords(item.endsAt)}`)
    .join("; ");
  const more =
    ending.length > ENDING_NAMED ? `; and ${String(ending.length - ENDING_NAMED)} more` : "";
  return {
    ...{ icon: "ending", title: `${plural(ending.length, "Premium Period")} ending this week` },
    line: `${named}${more}`,
    href: ending.length === 1 ? `/admin/students/${first.studentId}` : studentsHref({}),
    go: "See",
  };
}

function ticketsItem({ tickets }: OverviewFacts): TodayItem | null {
  if (tickets.count === 0 || tickets.oldest === null) return null;
  const { number, name, title } = tickets.oldest;
  return {
    ...{ icon: "support", title: plural(tickets.count, "open support ticket") },
    line: `Oldest: ${ticketNumber(number)}, ${name}, “${title}”`,
    ...{ href: supportHref({ open: number }), go: "Answer" },
  };
}

/** "Needs you today", most urgent first, only what waits (story 181). */
export function todayItems(facts: OverviewFacts): readonly TodayItem[] {
  return [requestsItem, linksItem, markingItem, recordingItem, endingItem, ticketsItem]
    .map((item) => item(facts))
    .filter((item) => item !== null)
    .slice(0, TODAY_MAX);
}

/** What a figure says to a screen reader: its number, and that it needs an Admin. */
export function figureLabel(figure: Figure): string {
  const needs = figure.needs && figure.value > 0 ? ", needs you" : "";
  return `${figure.label}: ${String(figure.value)}${needs}. Open`;
}
