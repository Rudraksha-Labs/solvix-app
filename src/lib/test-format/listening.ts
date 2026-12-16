import { z } from "zod";

import { CHECK_SECONDS } from "@/lib/forms/recording-place";

import { list, problem, strict } from "./fields";
import { groupsSchema, type QuestionGroup } from "./groups";
import { mediaName, youtubeIdSchema } from "./media";

/**
 * Listening (README section 6; decision 204, 12 December 2026): one recording for the whole
 * Test, an audio file or a YouTube video, never cut. Each part gives its own "from" and "to" in
 * that recording, and the parts play one after another. A Listening Test has no "minutes" and
 * no "checkMinutes": its length is its parts' times plus a fixed checking time, 30 seconds
 * after each part (decision 215, 16 December 2026). A `source` is a time in the recording.
 */

/** A time in a recording: 7:45, 12:05 or 1:02:05. */
export const RECORDING_TIME = /^\d{1,2}:[0-5]\d(?::[0-5]\d)?$/;
const TIME_WORDS = "written like 7:45 or 1:02:05";

/** The checking time after each part, in seconds, for both Test Kinds (decision 215). */
export const LISTENING_CHECK_SECONDS = CHECK_SECONDS;

/** A time in a recording, in seconds. */
export function secondsOf(time: string): number {
  return time.split(":").reduce((total, part) => total * 60 + Number(part), 0);
}

const time = (key: string) =>
  z
    .string({
      error: (issue) =>
        issue.input === undefined
          ? `"${key}" is missing: a time in the recording, ${TIME_WORDS}`
          : `"${key}" must be a time in the recording, ${TIME_WORDS}`,
    })
    .regex(RECORDING_TIME, `"${key}" must be a time in the recording, ${TIME_WORDS}`);

function timesRule(
  part: { readonly groups: readonly QuestionGroup[] },
  context: z.RefinementCtx,
): void {
  part.groups.forEach((group, groupIndex) => {
    group.questions.forEach((question, index) => {
      if (question.source !== undefined && !RECORDING_TIME.test(question.source))
        problem(
          context,
          ["groups", groupIndex, "questions", index, "source"],
          '"source" must be a time in the recording, written like 0:42 or 12:05',
        );
    });
  });
}

const OWN_RECORDING =
  'a part has no "recording" of its own: give one "recording" for the whole Test in "listening", and "from" and "to" on each part';

const part = strict(
  { from: time("from"), to: time("to"), groups: groupsSchema },
  { misplaced: { recording: OWN_RECORDING } },
)
  .superRefine((each, context) => {
    if (secondsOf(each.to) <= secondsOf(each.from))
      problem(context, ["to"], '"to" must come after "from"');
  })
  .superRefine(timesRule);

const RECORDING_SHAPE =
  '"recording" must be exactly one of {"audio": "a-file-name.mp3"} or {"youtube": "the video id"}';

/** The Test's one recording: a file or a video. */
export const listeningRecordingSchema = z
  .strictObject(
    {
      audio: mediaName("audio", "the audio file").optional(),
      youtube: youtubeIdSchema.optional(),
    },
    { error: RECORDING_SHAPE },
  )
  .superRefine((recording, context) => {
    const given = Number(recording.audio !== undefined) + Number(recording.youtube !== undefined);
    if (given !== 1) problem(context, [], RECORDING_SHAPE);
  });

export type ListeningRecording = z.infer<typeof listeningRecordingSchema>;

type Times = readonly { readonly from: string; readonly to: string }[];

/** The parts play in order: each starts at or after the end of the part before. */
function orderRule(content: { readonly parts: Times }, context: z.RefinementCtx): void {
  content.parts.forEach((each, index) => {
    const before = content.parts[index - 1];
    if (before !== undefined && secondsOf(each.from) < secondsOf(before.to))
      problem(
        context,
        ["parts", index, "from"],
        `"from" must not come before the part before's "to"`,
      );
  });
}

const CHECK_MINUTES =
  'there is no "checkMinutes": Solvix gives 30 seconds to check answers after each part';

/** A Listening Test's content. */
export const listeningSchema = strict(
  {
    recording: listeningRecordingSchema,
    parts: list(part, 1, '"parts" must be a list with at least one part'),
  },
  {
    missing: 'a listening Test needs its "listening" part',
    misplaced: { checkMinutes: CHECK_MINUTES },
  },
).superRefine(orderRule);

export type ListeningContent = z.infer<typeof listeningSchema>;

/** The recording without its times: the file or the video. */
export type RecordingSource =
  | { readonly audio: string; readonly youtube?: undefined }
  | { readonly youtube: string; readonly audio?: undefined };

/** What one part plays: a stretch of the Test's recording, in seconds. */
export type PartStretch = {
  readonly recording: RecordingSource;
  readonly from: number;
  readonly to: number;
};

/** The source of the Test's one recording. */
export function recordingSource(recording: ListeningRecording): RecordingSource {
  return recording.audio === undefined
    ? { youtube: recording.youtube ?? "" }
    : { audio: recording.audio };
}

/** Each part's stretch of the Test's one recording, in seconds (decision 204). */
export function partStretches(content: ListeningContent): readonly PartStretch[] {
  return content.parts.map((each) => ({
    recording: recordingSource(content.recording),
    from: secondsOf(each.from),
    to: secondsOf(each.to),
  }));
}

/** How long a Listening Test lasts, in seconds: each part, then its checking time. */
export function listeningSeconds(content: ListeningContent): number {
  return partStretches(content).reduce(
    (total, each) => total + each.to - each.from + LISTENING_CHECK_SECONDS,
    0,
  );
}

/** How long a Listening Test lasts, in whole minutes, rounded up (cards and lists). */
export function listeningMinutes(content: ListeningContent): number {
  return Math.ceil(listeningSeconds(content) / 60);
}
