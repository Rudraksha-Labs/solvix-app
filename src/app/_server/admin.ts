import "server-only";

import { notFound } from "next/navigation";
import type { z } from "zod";

import type { EntrySchema, Form } from "@/lib/entry";
import {
  defineGatedFormAction,
  type ActionContext,
  type FormState,
  type Gate,
} from "@/lib/entry/server";
import type { AccountUser } from "@/modules/accounts";
import type { Uploader } from "@/modules/files";

import { currentUser } from "./accounts";

/**
 * The admin area's one guard (story 178; spec, Architecture): every admin page, the admin frame
 * and every admin server action ask it first. Anyone who is not a logged-in, active Admin gets
 * "not found", so a Student or a visitor cannot even see that the area exists.
 */
export async function requireAdmin(): Promise<AccountUser> {
  const user = await currentUser();
  if (user?.role !== "admin") notFound();
  return user;
}

/** What an admin action answers to anyone who is not an Admin. */
export type AdminRefusal = { readonly problem: "not-found" };

type AdminHandler<S extends EntrySchema, R> = (
  input: z.output<S>,
  context: ActionContext & { readonly admin: AccountUser },
) => Promise<R>;

const NOT_FOUND: AdminRefusal = { problem: "not-found" };

/** Who may call an admin action: an Admin; anyone else gets "not found" before any input is read. */
const adminGate: Gate<AccountUser, AdminRefusal> = async (context) => {
  const admin = await currentUser();
  if (admin?.role === "admin") return { who: admin };
  context.logger.warn("refused an admin action", { reason: "not an admin" });
  return { refused: NOT_FOUND };
};

/**
 * An admin form's server action: the guard first (anyone who is not an Admin gets "not found",
 * whatever they send), then defineFormAction's checks (same origin, strict schema, safe errors);
 * the handler runs only for an Admin and is told who it is.
 */
export function defineAdminAction<S extends EntrySchema, R>(
  form: Form<S>,
  handler: AdminHandler<S, R>,
): (previous: FormState<R | AdminRefusal>, data: FormData) => Promise<FormState<R | AdminRefusal>> {
  return defineGatedFormAction<S, AccountUser, R | AdminRefusal>(
    form,
    adminGate,
    (input, context, admin) => handler(input, { ...context, admin }),
  );
}

/**
 * The Admin asking, for a route handler (ticket 17's uploads and downloads): null for anyone
 * else, which the route answers with "not found", as the admin pages do.
 */
export async function adminForRoute(): Promise<Uploader | null> {
  const user = await currentUser();
  return user?.role === "admin" ? { userId: user.id, role: "admin" } : null;
}
