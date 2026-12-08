import { z } from "zod";

/**
 * A Test being built by hand (ticket 29; stories 215 to 225): the form's work, kept as a Draft
 * even while unfinished (story 223). It mirrors the Standard Test Format closely, so that it
 * becomes a value of the format by `toTestFile` and a Test of the form's kinds comes back from the
 * format unchanged (`fromTestFile`). What it is missing is said by the format itself (ADR 0009).
 * Question numbers, paragraph letters and option ids are not kept: they follow the order. In a
 * summary's text a gap is written `{k}`, the group's own k-th question; the screen shows the
 * Test's numbers. Safe in the browser; the server checks every save with `workSchema`.
 */

/** The Release 1 Question Types the form adds (README section 12); the rest come in Release 3. */
export const FORM_TYPES = [
  "multiple_choice",
  "true_false_not_given",
  "yes_no_not_given",
  "matching_headings",
  "sentence_completion",
  "summary_completion",
  "matching_information",
  "matching_features",
  "short_answer",
  "diagram_label_completion",
] as const;
export type FormType = (typeof FORM_TYPES)[number];

/** The form's own limits: generous, so the format, not the form, says what is wrong. */
export const WORK_LIMITS = {
  title: 200,
  short: 2000,
  long: 20_000,
  sections: 4,
  paragraphs: 26,
  groups: 20,
  questions: 40,
  options: 6,
  headings: 16,
  /** The list a Matching Features group matches against (people, places, dates). */
  list: 16,
  answers: 12,
  name: 100,
} as const;

/**
 * A wrong choice a reason is written for: TRUE, FALSE, YES, NO or NOT GIVEN, or the letter of a
 * paragraph (Matching Information) or of an item of the list (Matching Features).
 */
const WRONG_CHOICE = /^(?:TRUE|FALSE|YES|NO|NOT GIVEN|[A-Z])$/;

const longText = z.string().max(WORK_LIMITS.long);
const shortText = z.string().max(WORK_LIMITS.short);
const count = z.number().int().min(0).max(999).nullable();

const choiceSchema = z.strictObject({ text: shortText, whyNot: shortText });

const questionSchema = z.strictObject({
  prompt: shortText,
  options: z.array(choiceSchema).max(WORK_LIMITS.options),
  answers: z.array(z.string().max(WORK_LIMITS.short)).max(WORK_LIMITS.answers),
  explanation: shortText,
  source: z.string().max(20),
  /** Why each wrong choice is wrong, by the choice: TRUE, NOT GIVEN, or a letter. */
  whyNot: z.record(z.string().regex(WRONG_CHOICE), shortText),
});

const groupSchema = z.strictObject({
  type: z.enum(FORM_TYPES),
  instruction: shortText,
  wordLimit: z.number().int().min(1).max(5).nullable(),
  text: longText,
  headings: z.array(shortText).max(WORK_LIMITS.headings),
  /** Matching Features: the list to match against, lettered A, B, C by its order. */
  options: z.array(shortText).max(WORK_LIMITS.list).default([]),
  /** Matching Information and Matching Features: whether a letter may be used more than once. */
  optionsReusable: z.boolean().nullable().default(null),
  /** Diagram Label Completion: the diagram's file name in the Test. */
  image: z.string().max(WORK_LIMITS.name).default(""),
  questions: z.array(questionSchema).max(WORK_LIMITS.questions),
});

const groups = z.array(groupSchema).max(WORK_LIMITS.groups);

const passageSchema = z.strictObject({
  title: z.string().max(WORK_LIMITS.title),
  paragraphs: z.array(longText).max(WORK_LIMITS.paragraphs),
  groups,
});

const recordingSchema = z.strictObject({
  source: z.enum(["audio", "youtube"]),
  audio: z.string().max(WORK_LIMITS.name),
  youtube: z.string().max(WORK_LIMITS.name),
});

const partSchema = z.strictObject({ recording: recordingSchema, groups });

const taskSchema = z.strictObject({
  task: z.union([z.literal(1), z.literal(2)]),
  text: longText,
  image: z.string().max(WORK_LIMITS.name),
  minWords: count,
  modelAnswer: longText,
});

const kind = z.enum(["express", "module"]);
const top = { kind, title: z.string().max(WORK_LIMITS.title), minutes: count };

/** The work as the server accepts it: every field known, none too long (ADR 0010). */
export const workSchema = z.discriminatedUnion("module", [
  z.strictObject({
    ...top,
    module: z.literal("reading"),
    passages: z.array(passageSchema).max(WORK_LIMITS.sections),
  }),
  z.strictObject({
    ...top,
    module: z.literal("listening"),
    checkMinutes: z.number().min(0).max(99).nullable(),
    parts: z.array(partSchema).max(WORK_LIMITS.sections),
  }),
  z.strictObject({
    ...top,
    module: z.literal("writing"),
    tasks: z.array(taskSchema).max(2),
  }),
]);

export type Work = z.infer<typeof workSchema>;
export type ReadingWork = Extract<Work, { module: "reading" }>;
export type ListeningWork = Extract<Work, { module: "listening" }>;
export type WritingWork = Extract<Work, { module: "writing" }>;
export type WorkGroup = z.infer<typeof groupSchema>;
export type WorkQuestion = z.infer<typeof questionSchema>;
export type WorkChoice = z.infer<typeof choiceSchema>;
export type WorkPassage = z.infer<typeof passageSchema>;
export type WorkPart = z.infer<typeof partSchema>;
export type WorkTask = z.infer<typeof taskSchema>;
export type FormModule = Work["module"];
export type FormKind = Work["kind"];
