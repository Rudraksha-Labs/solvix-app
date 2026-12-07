import { bandText } from "@/lib/forms/band-tables";
import { whenWords } from "@/lib/time";
import type { FailedMarking, Flags, MarkingMonth, MarkingToRead } from "@/modules/marking";

import type { Said } from "../../consultancies/_parts/words";

/**
 * The words of the AI Marking page (ticket 32; stories 247 to 252; prototype: Admin, AI
 * Marking). Pure, so they are tested on their own. Every band is called an estimate (DS-7).
 */
export const AI_MARKING = {
  title: "AI Marking",
  line: "AI marks Writing only, twice for each answer.",
  settings: "AI Provider settings",
  month: "This month",
  failed: "Failed Markings",
  noneFailed: "No Marking has failed.",
  meanwhile: "The Student sees “Your result is being prepared” meanwhile.",
  flagged: "Flagged",
  flaggedLine:
    "Marked a third time because the markings disagreed, or the band is far from the Student's other bands. The Student already sees the band given. Read each one; keep the band or change it.",
  allRead: "Every flagged Marking has been read.",
  read: "Read",
  sample: "A random sample of recent Markings",
  sampleLine:
    "Drawn afresh each morning from the last week's Markings, to read as they were marked.",
  noSample: "No sample yet. One is drawn each morning from the last week's Markings.",
  provider: "The AI Provider",
  noProvider: "No AI Provider is set yet. Choose one in Settings.",
  estimate:
    "Every band is an estimate. The band given is the lower of two markings that agree, or the middle of three.",
  answer: "The Student's answer",
  task: "The task",
  readText: "Read the task and the answer",
  newBand: "New task band",
  why: "Why the band changes",
  whyHint:
    "The Student will be told that their band was changed, and this reason. Kept in the history of actions.",
  keep: "Keep this band",
  change: "Change the band",
  changeAndTell: "Change the band and tell the Student",
  back: "Back",
  runAgain: "Run again",
  open: "Open it",
  openAgain: "Open it again",
  readIt: "Read it",
  toRead: "To read",
} as const;

export type Figure = { readonly label: string; readonly value: string };

/** This month's four figures (story 247). */
export function monthFigures(month: MarkingMonth): readonly Figure[] {
  const average = month.averageSeconds === null ? "None yet" : `${String(month.averageSeconds)} s`;
  return [
    { label: "Markings", value: String(month.markings) },
    { label: "Failed", value: String(month.failed) },
    { label: "Flagged", value: String(month.flagged) },
    { label: "Average time", value: average },
  ];
}

const PROBLEMS: Readonly<Record<string, string>> = {
  "not-set": "No AI Provider was set",
  "no-key": "No API key was saved",
  "unreadable-key": "The saved API key could not be read",
  key: "The AI Provider refused the API key",
  model: "The AI Provider does not know the model",
  busy: "The AI Provider was busy: too many calls",
  unreachable: "The AI Provider could not be reached",
  timeout: "The AI Provider did not answer in time",
  unfit: "The AI Provider's answer did not fit the checklist",
  "no-answer": "The answer could not be read",
  error: "Something went wrong while marking",
};

/** Why a Marking failed, by the kind of problem kept with it. */
export function failedWhy(kind: string | null): string {
  const known = kind !== null && Object.hasOwn(PROBLEMS, kind) ? PROBLEMS[kind] : undefined;
  return known ?? "The AI Provider refused the request";
}

export function failedLine(row: FailedMarking, now: Date): string {
  const tries = row.tries === 1 ? "1 try" : `${String(row.tries)} tries`;
  return `${whenWords(row.failedAt, now)} · ${tries} · ${failedWhy(row.problem)}`;
}

export function taskName(place: number): string {
  return `Task ${String(place)}`;
}

/** "Academic Writing 1, Task 2". */
export function markingTitle(row: { readonly title: string; readonly place: number }): string {
  return `${row.title}, ${taskName(row.place)}`;
}

const listed = (bands: readonly number[]): string => {
  const shown = bands.map(bandText);
  return shown.length < 2
    ? shown.join("")
    : `${shown.slice(0, -1).join(", ")} and ${shown.at(-1) ?? ""}`;
};

/** Why a Marking was flagged, with what to look at: the Criteria apart, or the bands compared. */
export function flagWhy(flags: Flags): string {
  const reasons: string[] = [];
  if (flags.disagreed.length > 0) {
    const apart = flags.disagreed.map((item) => `${item.criterion} ${listed(item.bands)}`);
    reasons.push(`The markings disagreed by more than half a band: ${apart.join("; ")}`);
  }
  const far = flags.outOfLine;
  if (far !== null) {
    const others = [
      far.reading === null ? null : `Reading ${bandText(far.reading)}`,
      far.listening === null ? null : `Listening ${bandText(far.listening)}`,
    ].filter((item) => item !== null);
    reasons.push(
      `Writing is far from the Student's other bands: Writing ${bandText(far.writing)}, ${others.join(", ")}`,
    );
  }
  return reasons.join(". ");
}

type Readable = Pick<MarkingToRead, "read" | "shown" | "band">;

/** What the Student sees now, at the top of a flagged Marking. */
export function seesLine(marking: Readable): string {
  if (marking.read?.state === "changed")
    return `The Student now sees ${bandText(marking.band)}. They were told it changed from ${bandText(marking.shown)}, with your reason.`;
  if (marking.read?.state === "kept")
    return `The Student sees ${bandText(marking.band)}, shown straight away. It was kept, so nothing changed for them.`;
  return `The Student already sees ${bandText(marking.shown)} (shown straight away). Keep it, or change it and the Student is told.`;
}

/** A read Marking's line in the list: kept or changed, by whom and when. */
export function readLine(marking: Readable, by: string, now: Date): string {
  const when = marking.read === null ? "" : whenWords(marking.read.at, now);
  const what =
    marking.read?.state === "changed"
      ? `Changed from ${bandText(marking.shown)} to ${bandText(marking.band)}; the Student was told`
      : `Kept at ${bandText(marking.band)}`;
  return `${what} · by ${by}, ${when}`;
}

/** What the Student's Tier showed them on this Result (story 251). */
export function tierShowed(depth: MarkingToRead["depth"]): string {
  return depth === "detailed"
    ? "This Student's Tier showed them the bands, what went wrong under each Criterion and the Model Answer."
    : "This Student's Tier showed them the bands and the Model Answer, not what went wrong.";
}

const REFUSALS: Readonly<Record<string, string>> = {
  "not-found": "That Marking is no longer there. Refresh the page.",
  "not-failed": "That Marking is not failed any more. Refresh the page.",
  "not-flagged": "That Marking is not waiting to be read. Refresh the page.",
  "already-read": "Another Admin has read this Marking already. Refresh the page.",
  "same-band": "That is the band given. Choose another band, or keep it.",
};

export function refusalWords(reason: string): Said {
  const known = Object.hasOwn(REFUSALS, reason) ? REFUSALS[reason] : undefined;
  return { text: known ?? REFUSALS["not-found"] ?? "", failed: true };
}

export function keptSaid(student: string, band: number): Said {
  return { text: `Kept at ${bandText(band)}. ${student}'s Result stays as it is.`, failed: false };
}

export function changedSaid(student: string, band: number): Said {
  return { text: `Changed to ${bandText(band)}. ${student} was told.`, failed: false };
}

export function ranAgainSaid(student: string): Said {
  return { text: `Running again. ${student}'s Result shows when it is marked.`, failed: false };
}
