import { z } from "zod";

import { blankableText, isNotObject, list, strict, text, whole } from "./fields";
import { recordingSchema } from "./media";

/**
 * Speaking (README section 9; shown from Release 2): Parts 1 and 3 are the examiner's questions,
 * each with its recording; Part 2 is a cue card with time to prepare and to talk.
 */

const spokenQuestion = strict({
  text: text("text"),
  recording: recordingSchema,
  modelAnswer: text("modelAnswer").optional(),
});

const PART_TWO_ONLY = [
  "cueCard",
  "prepSeconds",
  "talkSeconds",
  "followUp",
  "recording",
  "modelAnswer",
];

const PART_FIELDS = ["part", "questions", ...PART_TWO_ONLY];

function questionPart<N extends 1 | 3>(part: N) {
  const misplaced = Object.fromEntries(
    PART_TWO_ONLY.map((field) => [
      field,
      `"${field}" does not belong to Part ${String(part)}; in Parts 1 and 3 each question has its own recording and Model Answer`,
    ]),
  );
  return strict(
    {
      part: z.literal(part),
      questions: list(spokenQuestion, 1, '"questions" must list the examiner\'s questions'),
    },
    { misplaced, allowed: PART_FIELDS },
  );
}

const POINTS = '"points" must list 2 to 5 things to talk about';

const cueCard = strict({
  topic: text("topic"),
  points: list(
    z.string({ error: POINTS }).refine((point) => point.trim() !== "", POINTS),
    2,
    POINTS,
  ).max(5, POINTS),
  closing: blankableText("closing").optional(),
});

const cueCardPart = strict(
  {
    part: z.literal(2),
    cueCard,
    prepSeconds: whole(
      30,
      120,
      '"prepSeconds" must be a whole number of seconds from 30 to 120',
    ).optional(),
    talkSeconds: whole(
      60,
      180,
      '"talkSeconds" must be a whole number of seconds from 60 to 180',
    ).optional(),
    recording: recordingSchema.optional(),
    modelAnswer: text("modelAnswer").optional(),
    followUp: blankableText("followUp").optional(),
  },
  {
    misplaced: {
      questions:
        'Part 2 has a "cueCard", not "questions" (put a rounding-off question in "followUp")',
    },
    allowed: PART_FIELDS,
  },
);

const speakingPart = z.discriminatedUnion("part", [questionPart(1), cueCardPart, questionPart(3)], {
  error: (issue) =>
    isNotObject(issue.input) ? "must be an object written in { }" : '"part" must be 1, 2 or 3',
});

/** A Speaking Test's content: its parts, each once, in order. */
export const speakingSchema = strict(
  { parts: list(speakingPart, 1, '"parts" must be a list with at least one part') },
  { missing: 'a speaking Test needs its "speaking" part' },
);

export type SpeakingContent = z.infer<typeof speakingSchema>;
export type SpeakingPart = SpeakingContent["parts"][number];
