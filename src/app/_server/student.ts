import "server-only";

import type { z } from "zod";

import type { EntrySchema } from "@/lib/entry";
import { defineAction, type ActionContext, type ActionResult } from "@/lib/entry/server";
import type { AccountUser } from "@/modules/accounts";

import { currentUser } from "./accounts";

/**
 * The Student side's actions (spec: every Student request is checked for ownership): the checks
 * of defineAction (same origin, strict schema, safe errors), then who is asking. A visitor or an
 * Admin gets the handler's `refused` answer, the same one a Student gets for a record that is not
 * theirs, so nothing tells them apart. The handler runs only for a Student and is told who.
 */
type StudentHandler<S extends EntrySchema, R> = (
  input: z.output<S>,
  context: ActionContext & { readonly student: AccountUser },
) => Promise<R>;

export function defineStudentAction<S extends EntrySchema, R>(
  schema: S,
  refused: R,
  handler: StudentHandler<S, R>,
): (input: unknown) => Promise<ActionResult<R>> {
  return defineAction(schema, async (input, context): Promise<R> => {
    const student = await currentUser();
    if (student?.role !== "student") {
      context.logger.warn("refused a student action", { reason: "not a student" });
      return refused;
    }
    return handler(input, { ...context, student });
  });
}
