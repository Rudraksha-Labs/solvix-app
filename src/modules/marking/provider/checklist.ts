import { z } from "zod";

/**
 * The Marking port's request and reply (ticket 30; ADR 0006): one call per marking of one Writing
 * answer. The provider first judges the whole answer under each Criterion (a band and one reason;
 * owner, 9 December 2026), then answers a fixed checklist of yes or no questions, and at the
 * detailed depth says what went well and wrong under each Criterion, with short quotes. The task's
 * Model Answer is sent as a reference. The reply is JSON, checked twice: parsed against the shape
 * the provider is asked for, then that it fits the request exactly (every Criterion judged once,
 * every question answered once, nothing else).
 */

const TEXT_MAX = 20_000;
/** A picture's most bytes: the import limit for a picture. */
const PICTURE_MAX = 2 * 1024 * 1024;
const QUESTIONS_MAX = 120;
const POINTS_MAX = 5;

export const checklistRequest = z.strictObject({
  task: z.string().min(1).max(TEXT_MAX),
  /** The Model Answer uploaded with the Test: a reference, never the standard to copy. */
  modelAnswer: z.string().max(TEXT_MAX),
  answer: z.string().max(TEXT_MAX),
  /**
   * The task's picture (a Task 1 chart, table, diagram, map or process), attached to the call as
   * an image so the provider can check what the answer reports (owner, 9 December 2026).
   */
  picture: z
    .strictObject({
      bytes: z
        .custom<Uint8Array>((bytes) => bytes instanceof Uint8Array)
        .refine((bytes) => bytes.length <= PICTURE_MAX),
      mediaType: z.enum(["image/png", "image/jpeg", "image/webp"]),
    })
    .optional(),
  /** The Criteria to judge the whole answer under first, in order (empty for the connection test). */
  criteria: z.array(z.string().min(1).max(60)).max(4),
  questions: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-z0-9-]{1,40}$/),
        text: z.string().min(1).max(500),
      }),
    )
    .min(1)
    .max(QUESTIONS_MAX),
  /** The Criteria to say what went well and wrong under (detailed depth); empty for bands only. */
  commentOn: z.array(z.string().min(1).max(60)).max(4),
});

export type ChecklistRequest = z.input<typeof checklistRequest>;

const point = z.strictObject({ text: z.string().max(600), quote: z.string().max(300) });

const BAND_MAX = 9;
const REASON_MAX = 400;

/** The shape the provider is asked to answer in; the whole-answer judgement comes first. */
export const replyShape = z.strictObject({
  overall: z.array(
    z.strictObject({ criterion: z.string(), band: z.number(), reason: z.string().max(REASON_MAX) }),
  ),
  answers: z.array(z.strictObject({ id: z.string(), yes: z.boolean() })),
  comments: z.array(
    z.strictObject({
      criterion: z.string(),
      wentWell: z.array(point),
      wentWrong: z.array(point),
    }),
  ),
});

type ReplyShape = z.output<typeof replyShape>;

/** One point said about the answer, with a short quote from it. */
export type CommentPoint = { readonly text: string; readonly quote: string };

/** What went well and what went wrong under one Criterion (detailed depth; never a band). */
export type CriterionComment = {
  readonly criterion: string;
  readonly wentWell: readonly CommentPoint[];
  readonly wentWrong: readonly CommentPoint[];
};

/** The whole-answer judgement under one Criterion: a band from 0 to 9 in halves, and why. */
export type OverallJudgement = {
  readonly criterion: string;
  readonly band: number;
  readonly reason: string;
};

export type ChecklistReply = {
  /** The whole-answer judgement under each Criterion asked, in the request's order. */
  readonly overall: readonly OverallJudgement[];
  /** Each question's answer, by its id. */
  readonly answers: Readonly<Record<string, boolean>>;
  readonly comments: readonly CriterionComment[];
};

function answersFit(reply: ReplyShape, request: ChecklistRequest): boolean {
  const asked = request.questions.map((question) => question.id);
  const given = reply.answers.map((answer) => answer.id);
  return (
    given.length === asked.length &&
    new Set(given).size === given.length &&
    asked.every((id) => given.includes(id))
  );
}

function commentsFit(reply: ReplyShape, request: ChecklistRequest): boolean {
  const criteria = reply.comments.map((part) => part.criterion);
  return (
    new Set(criteria).size === criteria.length &&
    reply.comments.every(
      (part) =>
        request.commentOn.includes(part.criterion) &&
        part.wentWell.length <= POINTS_MAX &&
        part.wentWrong.length <= POINTS_MAX,
    )
  );
}

const isBand = (band: number): boolean =>
  Number.isInteger(band * 2) && band >= 0 && band <= BAND_MAX;

function overallFits(reply: ReplyShape, request: ChecklistRequest): boolean {
  const judged = reply.overall.map((part) => part.criterion);
  return (
    judged.length === request.criteria.length &&
    new Set(judged).size === judged.length &&
    request.criteria.every((criterion) => judged.includes(criterion)) &&
    reply.overall.every((part) => isBand(part.band))
  );
}

/** The whole-answer judgements in the request's order of Criteria. */
function inOrder(reply: ReplyShape, request: ChecklistRequest): readonly OverallJudgement[] {
  return request.criteria.flatMap((criterion) =>
    reply.overall.filter((part) => part.criterion === criterion),
  );
}

/** The reply as the rest of Marking uses it, or null when it does not fit the request. */
export function fittingReply(reply: ReplyShape, request: ChecklistRequest): ChecklistReply | null {
  if (!overallFits(reply, request) || !answersFit(reply, request) || !commentsFit(reply, request))
    return null;
  return {
    overall: inOrder(reply, request),
    answers: Object.fromEntries(reply.answers.map((answer) => [answer.id, answer.yes])),
    comments: reply.comments,
  };
}
