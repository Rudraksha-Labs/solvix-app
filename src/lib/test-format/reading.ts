import { z } from "zod";

import { list, problem, repeated, strict, text } from "./fields";
import { answersFromIds, reasonsFromIds } from "./group-rules";
import { groupsSchema, type QuestionGroup } from "./groups";

/**
 * Reading (README section 5): passages of lettered paragraphs, each with its question groups.
 * A Reading `source` is one of the passage's paragraph letters.
 */

const LETTER = /^[A-Z]$/;

const paragraph = strict({
  letter: z
    .string({ error: '"letter" must be one capital letter' })
    .regex(LETTER, '"letter" must be one capital letter')
    .optional(),
  text: text("text"),
});

type Passage = {
  readonly paragraphs: readonly { readonly letter?: string | undefined }[];
  readonly groups: readonly QuestionGroup[];
};

function lettersRule(letters: readonly string[], context: z.RefinementCtx): void {
  if (repeated(letters).length > 0) problem(context, [], "two paragraphs have the same letter");
  const expected = letters.map((_, index) => String.fromCharCode(65 + index));
  if (letters.some((letter, index) => letter !== expected[index]))
    problem(
      context,
      [],
      `paragraph letters must run A, B, C with none skipped (found ${letters.join(", ")})`,
    );
}

function sourcesRule(
  groups: readonly QuestionGroup[],
  letters: readonly string[],
  context: z.RefinementCtx,
): void {
  const named = letters.length > 0 ? letters.join(", ") : "none have letters";
  groups.forEach((group, groupIndex) => {
    group.questions.forEach((question, index) => {
      if (question.source !== undefined && !letters.includes(question.source))
        problem(
          context,
          ["groups", groupIndex, "questions", index, "source"],
          `"source" is "${question.source}", which is not a paragraph letter of this passage (${named})`,
        );
    });
  });
}

/** Matching information (7.5): the choices are the paragraph letters, so they must have some. */
function informationRule(
  groups: readonly QuestionGroup[],
  letters: readonly string[],
  context: z.RefinementCtx,
): void {
  groups.forEach((group, index) => {
    if (group.type !== "matching_information") return;
    if (letters.length === 0)
      problem(
        context,
        ["groups", index],
        "matching_information needs the passage's paragraphs to have letters",
      );
    else {
      answersFromIds(group.questions, letters, context, ["groups", index]);
      reasonsFromIds(group.questions, letters, context, ["groups", index]);
    }
  });
}

function passageRules(passage: Passage, context: z.RefinementCtx): void {
  const letters = passage.paragraphs.flatMap((item) =>
    item.letter !== undefined && LETTER.test(item.letter) ? [item.letter] : [],
  );
  lettersRule(letters, context);
  sourcesRule(passage.groups, letters, context);
  informationRule(passage.groups, letters, context);
}

const passage = strict({
  title: text("title", 160),
  paragraphs: list(paragraph, 1, '"paragraphs" must be a list with at least one paragraph'),
  groups: groupsSchema,
}).superRefine(passageRules);

/** A Reading Test's content. */
export const readingSchema = strict(
  { passages: list(passage, 1, '"passages" must be a list with at least one passage') },
  { missing: 'a reading Test needs its "reading" part' },
);

export type ReadingContent = z.infer<typeof readingSchema>;
