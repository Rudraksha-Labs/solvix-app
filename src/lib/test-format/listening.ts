import { z } from "zod";

import { list, problem, strict } from "./fields";
import { groupsSchema, type QuestionGroup } from "./groups";
import { recordingSchema } from "./media";

/**
 * Listening (README section 6): parts, each the whole recording of one part with its question
 * groups. A Listening `source` is a time in the recording.
 */

const TIME = /^\d{1,2}:[0-5]\d$/;

function timesRule(
  part: { readonly groups: readonly QuestionGroup[] },
  context: z.RefinementCtx,
): void {
  part.groups.forEach((group, groupIndex) => {
    group.questions.forEach((question, index) => {
      if (question.source !== undefined && !TIME.test(question.source))
        problem(
          context,
          ["groups", groupIndex, "questions", index, "source"],
          '"source" must be a time in the recording, written like 0:42 or 12:05',
        );
    });
  });
}

const part = strict({ recording: recordingSchema, groups: groupsSchema }).superRefine(timesRule);

const CHECK_MINUTES =
  '"checkMinutes" must be a number from 0 to 15: the time to check answers after the recording';

/** A Listening Test's content. */
export const listeningSchema = strict(
  {
    checkMinutes: z.number({ error: CHECK_MINUTES }).min(0, CHECK_MINUTES).max(15, CHECK_MINUTES),
    parts: list(part, 1, '"parts" must be a list with at least one part'),
  },
  { missing: 'a listening Test needs its "listening" part' },
);

export type ListeningContent = z.infer<typeof listeningSchema>;
