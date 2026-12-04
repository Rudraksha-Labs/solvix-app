import { z } from "zod";

/**
 * The Marking port's request and reply (ticket 30; ADR 0006): a fixed checklist of yes or no
 * questions about one Writing answer, and at the detailed depth what went wrong under each
 * Criterion, with short quotes. The reply is checked twice: by the shape the provider is asked
 * for, then that it fits the request exactly (every question answered once, nothing else).
 */

const TEXT_MAX = 20_000;
const QUESTIONS_MAX = 120;
const POINTS_MAX = 5;

export const checklistRequest = z.strictObject({
  task: z.string().min(1).max(TEXT_MAX),
  answer: z.string().max(TEXT_MAX),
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

/** The shape the provider is asked to answer in. */
export const replyShape = z.strictObject({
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

export type ChecklistReply = {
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

/** The reply as the rest of Marking uses it, or null when it does not fit the request. */
export function fittingReply(reply: ReplyShape, request: ChecklistRequest): ChecklistReply | null {
  if (!answersFit(reply, request) || !commentsFit(reply, request)) return null;
  return {
    answers: Object.fromEntries(reply.answers.map((answer) => [answer.id, answer.yes])),
    comments: reply.comments,
  };
}
