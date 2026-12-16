import { z } from "zod";

import { defineForm } from "@/lib/entry";
import { workSchema } from "@/lib/test-form";

import { ANSWER_SHAPES, QUESTION_NUMBER_MAX, WRITING_TASKS_MAX } from "./attempts";

/**
 * The Question Bank's forms (ticket 18; stories 226 to 231): publish, hide, copy and delete name
 * one Test by its id. Ticket 29 adds starting a Test by hand, saving the entry form and checking a
 * YouTube link. One schema, used by the page and checked again by the server (ADR 0010).
 * Safe in the browser.
 */
export const testIdForm = defineForm(z.strictObject({ testId: z.uuid() }));

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** The longest form work the server reads, as JSON text: far above a whole Module Test. */
export const WORK_JSON_MAX = 600_000;

const JSON_WORDS = "The form could not be read. Reload the page and try again.";

/** A field of JSON text, read and then checked by `schema`. */
function jsonField<S extends z.ZodType>(schema: S, max: number) {
  return z
    .string()
    .max(max)
    .transform((text, context): unknown => {
      try {
        return JSON.parse(text);
      } catch {
        context.addIssue({ code: "custom", message: JSON_WORDS });
        return z.NEVER;
      }
    })
    .pipe(schema);
}

/** Starting a Test by hand (story 215): its Module and Test Kind; Speaking comes later. */
export const newTestForm = defineForm(
  z
    .strictObject({
      module: z.enum(["reading", "listening", "writing"]),
      /** None for Listening: its Test Kind is chosen at the end of the form (decision 204). */
      kind: z.enum(["express", "module"]).optional(),
    })
    .refine((form) => form.module === "listening" || form.kind !== undefined, {
      path: ["kind"],
      error: "Choose a Test Kind.",
    }),
);

/** Choosing at the end of a Listening Test's form (decision 204): one Module Mock, or Express Mocks. */
export const chooseKindForm = defineForm(
  z.strictObject({ testId: z.uuid(), kind: z.enum(["express", "module"]) }),
);

/** Each part's times of a Listening Test, changed without the form (spec story 29), as JSON. */
export const timesForm = defineForm(
  z.strictObject({
    testId: z.uuid(),
    times: jsonField(
      z.array(z.strictObject({ from: z.string().max(10), to: z.string().max(10) })).max(4),
      2_000,
    ),
  }),
);

/** Saving the entry form (story 223): the Test and the form's work, as JSON. */
export const saveWorkForm = defineForm(
  z.strictObject({ testId: z.uuid(), work: jsonField(workSchema, WORK_JSON_MAX) }),
);

/** "Check the link" (story 220): one YouTube video id, from a Test the Admin is editing. */
export const checkLinkForm = defineForm(
  z.strictObject({ testId: z.uuid(), videoId: z.string().regex(VIDEO_ID) }),
);

/** The part of a YouTube address that holds the video's id. */
function idPart(url: URL): string {
  const host = url.hostname.replace(/^(www|m)\./, "");
  const [, first = "", second = ""] = url.pathname.split("/");
  if (host === "youtu.be") return first;
  if (host === "youtube-nocookie.com") return second;
  if (host !== "youtube.com") return "";
  return url.pathname === "/watch" ? (url.searchParams.get("v") ?? "") : second;
}

/** A YouTube video's id from a link an Admin pastes, or the id itself; null when it has none. */
export function videoIdOf(link: string): string | null {
  const text = link.trim();
  if (VIDEO_ID.test(text)) return text;
  if (!URL.canParse(text)) return null;
  const url = new URL(text);
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const id = idPart(url);
  return VIDEO_ID.test(id) ? id : null;
}

/** The longest preview's answers as sent: two whole Writing tasks, escaped, with room to spare. */
export const PREVIEW_JSON_MAX = 300_000;
/** The longest a preview may say it ran: four hours, beyond any Test's time. */
export const PREVIEW_SECONDS_MAX = 4 * 60 * 60;

function eachOnce(list: readonly { readonly number: number }[]): boolean {
  return new Set(list.map((item) => item.number)).size === list.length;
}

const previewAnswers = z.discriminatedUnion("module", [
  z.strictObject({
    module: z.enum(["reading", "listening"]),
    answers: z
      .array(ANSWER_SHAPES.objective)
      .max(QUESTION_NUMBER_MAX)
      .refine(eachOnce, "Each question once."),
  }),
  z.strictObject({
    module: z.literal("writing"),
    answers: z
      .array(ANSWER_SHAPES.writing)
      .max(WRITING_TASKS_MAX)
      .refine(eachOnce, "Each task once."),
  }),
]);

export type PreviewAnswers = z.output<typeof previewAnswers>;

/**
 * Submitting an Admin's preview of a Test (story 225): the Test and the answers given, checked as
 * a Student's are, for the Module the preview was of. Nothing of it is kept.
 */
export const previewForm = defineForm(
  z.strictObject({
    testId: z.uuid(),
    answers: jsonField(previewAnswers, PREVIEW_JSON_MAX),
    /** The seconds the preview ran, for the Result's time taken: at most four hours. */
    seconds: z
      .string()
      .regex(/^\d{1,5}$/)
      .transform(Number)
      .pipe(z.number().max(PREVIEW_SECONDS_MAX)),
  }),
);
