import type { Executor } from "@/lib/db";
import { groupsOf } from "@/lib/test-format";
import type { FileStorage } from "@/modules/files";

import { ownAttempt } from "./rows";
import { versionOf } from "./running";
import { addresses } from "./sign";

/**
 * A submitted Attempt's diagrams, for its Result (ticket 09; story 73): each Diagram Label
 * Completion group's picture by a short-lived address, with the instruction that describes it
 * and the questions it labels. Only for the Attempt's own Student and only once it is submitted
 * (while it runs, the sheet carries them); none for anyone else, or a Test without diagrams.
 */

export type ResultDiagram = {
  readonly numbers: readonly number[];
  readonly instruction: string;
  /** Null when the picture cannot be had now. */
  readonly image: string | null;
};

export type DiagramsInput = {
  readonly studentId: string;
  readonly attemptId: string;
  readonly at: Date;
};

export async function attemptDiagrams(
  db: Executor,
  input: DiagramsInput,
  storage: FileStorage,
): Promise<readonly ResultDiagram[]> {
  const row = await ownAttempt(db, input.studentId, input.attemptId);
  if (row?.submittedAt === null || row === null) return [];
  const test = await versionOf(db, row);
  if (test.module !== "reading" && test.module !== "listening") return [];
  const groups = groupsOf(test).flatMap((group) =>
    group.type === "diagram_label_completion" ? [group] : [],
  );
  if (groups.length === 0) return [];
  const signed = await addresses(
    db,
    { storage, at: input.at },
    row.versionId,
    groups.map((group) => group.image),
  );
  return groups.map((group, index) => ({
    numbers: group.questions.map((question) => question.number),
    instruction: group.instruction,
    image: signed[index] ?? null,
  }));
}
