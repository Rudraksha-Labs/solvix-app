import type { z } from "zod";

import { list, oneOf, strict, text, whole } from "./fields";
import { mediaName } from "./media";

/**
 * Writing (README section 8): one task for an Express Test, Task 1 then Task 2 for a Module
 * Test, each with its Model Answer, the only ideal answer Students see.
 */

const task = strict({
  task: oneOf([1, 2], '"task" must be 1 or 2: which set of Criteria applies'),
  text: text("text"),
  image: mediaName("image", "the image").optional(),
  minWords: whole(20, 400, '"minWords" must be a whole number from 20 to 400'),
  modelAnswer: text("modelAnswer"),
});

/** A Writing Test's content. */
export const writingSchema = strict(
  { tasks: list(task, 1, '"tasks" must be a list with at least one task') },
  { missing: 'a writing Test needs its "writing" part' },
);

export type WritingContent = z.infer<typeof writingSchema>;
export type WritingTask = WritingContent["tasks"][number];
