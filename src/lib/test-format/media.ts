import { z } from "zod";

import { problem } from "./fields";
import { MEDIA_ENDINGS, SAFE_FILE_NAME, type MediaKind } from "./words";

/**
 * Pictures and recordings (README sections 2, 6 and 9): a Test names a file in its own folder,
 * never a web address; the one outside reference is a recording's YouTube video id.
 */

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
/** What the templates hold until a real video id is written (a Draft until replaced). */
export const YOUTUBE_PLACEHOLDER = "REPLACE_WITH_VIDEO_ID";

/** The problem with a media file's name, or null when it is a plain name of the right kind. */
export function mediaNameProblem(name: string, kind: MediaKind, what: string): string | null {
  if (!SAFE_FILE_NAME.test(name) || name.includes(".."))
    return `${what} "${name}" must be a plain file name: small letters, digits, hyphens and dots, no spaces, no folders, no web link`;
  const endings = MEDIA_ENDINGS[kind];
  if (!endings.some((ending) => name.endsWith(ending)))
    return `${what} "${name}" must end in ${endings.join(" or ")}`;
  return null;
}

/** A field naming a picture or recording in the Test's folder. */
export function mediaName(
  kind: MediaKind,
  what: string,
  missing = `${what} must be a file name`,
): z.ZodType<string> {
  return z
    .string({
      error: (issue) => (issue.input === undefined ? missing : `${what} must be a file name`),
    })
    .refine((name) => name.trim() !== "", `${what} must be a file name`)
    .superRefine((name, context) => {
      const found = name.trim() === "" ? null : mediaNameProblem(name, kind, what);
      if (found !== null) problem(context, [], found);
    });
}

const RECORDING_SHAPE =
  '"recording" must be exactly one of {"audio": "a-file-name.mp3"} or {"youtube": "the video id"}';

export const youtubeIdSchema = z
  .string({ error: RECORDING_SHAPE })
  .refine(
    (id) => id === YOUTUBE_PLACEHOLDER || YOUTUBE_ID.test(id),
    "the YouTube value must be the 11-character video id only (the part after v= in the link), not the whole link",
  );

/** A recording: an audio file in the folder, or an unlisted video on the Solvix channel. */
export const recordingSchema = z
  .strictObject(
    { audio: mediaName("audio", "the audio file").optional(), youtube: youtubeIdSchema.optional() },
    { error: RECORDING_SHAPE },
  )
  .superRefine((recording, context) => {
    const given = Number(recording.audio !== undefined) + Number(recording.youtube !== undefined);
    if (given !== 1) problem(context, [], RECORDING_SHAPE);
  });

export type Recording = z.infer<typeof recordingSchema>;
