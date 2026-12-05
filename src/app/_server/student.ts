import "server-only";

import { notFound } from "next/navigation";
import type { z } from "zod";

import type { EntrySchema } from "@/lib/entry";
import {
  defineGatedAction,
  type ActionContext,
  type ActionResult,
  type Gate,
} from "@/lib/entry/server";
import type { AccountUser } from "@/modules/accounts";

import { currentUser } from "./accounts";

/**
 * The Student side's actions (spec: every Student request is checked for ownership): the checks
 * of defineAction (same origin, strict schema, safe errors), and who is asking, asked before the
 * input is read. A visitor or an Admin gets the handler's `refused` answer, whatever they send,
 * the same one a Student gets for a record that is not theirs, so nothing tells them apart. The
 * handler runs only for a Student and is told who.
 */
type StudentHandler<S extends EntrySchema, R> = (
  input: z.output<S>,
  context: ActionContext & { readonly student: AccountUser },
) => Promise<R>;

function studentGate<R>(refused: R): Gate<AccountUser, R> {
  return async (context) => {
    const student = await currentUser();
    if (student?.role === "student") return { who: student };
    context.logger.warn("refused a student action", { reason: "not a student" });
    return { refused };
  };
}

export function defineStudentAction<S extends EntrySchema, R>(
  schema: S,
  refused: R,
  handler: StudentHandler<S, R>,
): (input: unknown) => Promise<ActionResult<R>> {
  return defineGatedAction(schema, studentGate(refused), (input, context, student) =>
    handler(input, { ...context, student }),
  );
}

/**
 * The Student asking for a Student page (ticket 44): every page of the Student side and the test
 * screen asks it first, as the admin pages ask requireAdmin. Anyone else (a visitor, an Admin)
 * gets "not found"; the frame around the page has already sent a visitor to log in and an Admin
 * to the admin area, but a page never relies on its frame.
 */
export async function requireStudent(): Promise<AccountUser> {
  const user = await currentUser();
  if (user?.role !== "student") notFound();
  return user;
}
