import type { PartRecording, RecordingState } from "@/modules/question-bank";

import type { CheckRecordingsResult } from "../actions";

/**
 * The words of a Listening recording (ticket 26; prototype: Admin, Question Bank's Recording
 * column and a Listening Test's page). A state is always a word beside its colour (DS-4).
 */

export const RECORDING_WORDS: Readonly<Record<RecordingState, string>> = {
  plays: "Plays",
  broken: "Cannot be played",
  unchecked: "Not checked",
  missing: "No recording yet",
};

export function partHead(part: PartRecording, parts: number): string {
  return parts === 1 ? "The recording" : `Part ${String(part.part)}: the recording`;
}

export function partSource(part: PartRecording): string {
  if (part.source === "audio") return `An audio file: ${part.ref}`;
  return `A YouTube video: ${part.state === "missing" ? "no video id yet" : part.ref}`;
}

export function durationWords(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = `${String(seconds % 60)} s`;
  return minutes === 0 ? rest : `${String(minutes)} min ${rest}`;
}

function playsLine(part: PartRecording): string {
  const facts = [part.seconds === null ? null : durationWords(part.seconds), part.listed].filter(
    (fact) => fact !== null,
  );
  return ["Plays", ...facts].join(", ");
}

export function partStateLine(part: PartRecording): string {
  if (part.state === "plays") return playsLine(part);
  if (part.state === "broken") return `Cannot be played: ${part.problem ?? ""}`;
  if (part.state === "unchecked") return "Not checked yet";
  return part.source === "audio"
    ? "No file yet: add it under Pictures and recordings"
    : "No video id yet: write it in the Test's file";
}

const recordings = (count: number): string =>
  count === 1 ? "1 recording cannot" : `${String(count)} recordings cannot`;

/** What "Check the recordings again" found, as a toast says it. */
export function checkedWords(result: CheckRecordingsResult | null): {
  readonly text: string;
  readonly failed: boolean;
} {
  if (result === null)
    return { text: "The recordings could not be checked. Try again.", failed: true };
  if (!result.ok)
    return { text: "This Test was not found. It may have been deleted.", failed: true };
  const unasked =
    result.unchecked === 0
      ? ""
      : `YouTube could not be asked about ${String(result.unchecked)}; try again later.`;
  if (result.broken === 0 && unasked === "")
    return { text: "Checked. Every recording plays.", failed: false };
  const broken = result.broken === 0 ? "" : `Checked. ${recordings(result.broken)} be played.`;
  return { text: [broken, unasked].filter((line) => line !== "").join(" "), failed: true };
}
