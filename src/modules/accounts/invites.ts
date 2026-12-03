import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

import { eq } from "drizzle-orm";

import { recordAdminAction } from "@/lib/admin-actions";
import type { Executor } from "@/lib/db";
import { inviteForm, inviteIdForm, joinAdminForm } from "@/lib/forms/admins";

import type { AccountUser } from "./accounts";
import { actingAdmin, type AdminCall } from "./acting-admin";
import { insertAdmin } from "./admin-user";
import type { Auth, AccountsDeps } from "./auth";
import type { RequestContext } from "./cookies";
import { ACCOUNT_LIMITS, slowedDown } from "./limits";
import { logInHere } from "./reset";
import type { InviteChangeResult, InviteResult, JoinResult } from "./results";
import { adminInvites, users } from "./tables";

/**
 * Inviting an Admin (story 176): an Admin types an email; Solvix emails a one-time 6-digit code;
 * the invited person types it with their own name and password, and is an Admin from then on. No
 * one ever sees or sets another person's password. Sending again replaces the code; cancelling
 * deletes the invite. Each step is written to the Admin action record.
 */

/** How long an invite's code works: 48 hours (prototype: Admins). */
export const INVITE_SECONDS = 48 * 60 * 60;
const INVITE_TRIES = 5;
const CODE_RANGE = 1_000_000;
const CODE_DIGITS = 6;
const MS_PER_SECOND = 1000;

type InviteRow = typeof adminInvites.$inferSelect;

function newCode(): string {
  return String(randomInt(0, CODE_RANGE)).padStart(CODE_DIGITS, "0");
}

/** The code is kept only as a hash keyed with the session secret and bound to the email. */
function hashCode(secret: string, email: string, code: string): string {
  return createHmac("sha256", secret).update(`admin-invite:${email}:${code}`).digest("hex");
}

function sameHash(stored: string, typed: string): boolean {
  const a = Buffer.from(stored, "hex");
  const b = Buffer.from(typed, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

function freshCode(deps: AccountsDeps, email: string, now: Date) {
  const code = newCode();
  const expires = new Date(now.getTime() + INVITE_SECONDS * MS_PER_SECOND);
  const stored = { codeHash: hashCode(deps.secret, email, code), codeExpiresAt: expires };
  return { code, stored: { ...stored, triesLeft: INVITE_TRIES } };
}

async function emailTaken(db: Executor, email: string): Promise<boolean> {
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  return user !== undefined;
}

async function sendInvite(
  deps: AccountsDeps,
  email: string,
  code: string,
  context: RequestContext,
) {
  await deps.sendMail(email, { template: "admin-invite", data: { code } }, context.correlationId);
}

/** Store the invite and its line in the record; null when the email already has one. */
async function storeInvite(
  deps: AccountsDeps,
  actor: AccountUser,
  email: string,
): Promise<{ readonly code: string } | null> {
  const now = new Date();
  const { code, stored } = freshCode(deps, email, now);
  const saved = await deps.db.transaction(async (tx) => {
    const values = { email, ...stored, invitedBy: actor.id, createdAt: now };
    const [row] = await tx.insert(adminInvites).values(values).onConflictDoNothing().returning();
    if (row === undefined) return false;
    const line = { adminId: actor.id, subject: "invite", subjectId: row.id, at: now } as const;
    await recordAdminAction(tx, { ...line, what: "invited an Admin" });
    return true;
  });
  return saved ? { code } : null;
}

export const inviteAdmin: AdminCall<InviteResult> = async (deps, actor, input, context) => {
  if (!(await actingAdmin(deps.db, actor))) return { ok: false, reason: "not-found" };
  const checked = inviteForm.check(input);
  if (!checked.ok) return { ok: false, reason: "invalid" };
  const { email } = checked.data;
  const stored = (await emailTaken(deps.db, email)) ? null : await storeInvite(deps, actor, email);
  if (stored === null) return { ok: false, reason: "taken" };
  await sendInvite(deps, email, stored.code, context);
  return { ok: true, email };
};

async function inviteById(db: Executor, input: unknown): Promise<InviteRow | null> {
  const checked = inviteIdForm.check(input);
  if (!checked.ok) return null;
  const [row] = await db
    .select()
    .from(adminInvites)
    .where(eq(adminInvites.id, checked.data.inviteId));
  return row ?? null;
}

export const sendInviteAgain: AdminCall<InviteChangeResult> = async (
  deps,
  actor,
  input,
  context,
) => {
  const invite = (await actingAdmin(deps.db, actor)) ? await inviteById(deps.db, input) : null;
  if (invite === null) return { ok: false, reason: "not-found" };
  const slow = await slowedDown(deps.limiter, ACCOUNT_LIMITS.codeSending, context, invite.email);
  if (slow !== null) return slow;
  const now = new Date();
  const { code, stored } = freshCode(deps, invite.email, now);
  await deps.db.transaction(async (tx) => {
    await tx.update(adminInvites).set(stored).where(eq(adminInvites.id, invite.id));
    const line = { adminId: actor.id, subject: "invite", subjectId: invite.id, at: now } as const;
    await recordAdminAction(tx, { ...line, what: "sent the code again" });
  });
  await sendInvite(deps, invite.email, code, context);
  return { ok: true, email: invite.email };
};

export const cancelInvite: AdminCall<InviteChangeResult> = async (deps, actor, input) => {
  const invite = (await actingAdmin(deps.db, actor)) ? await inviteById(deps.db, input) : null;
  if (invite === null) return { ok: false, reason: "not-found" };
  await deps.db.transaction(async (tx) => {
    await tx.delete(adminInvites).where(eq(adminInvites.id, invite.id));
    const line = { adminId: actor.id, subject: "invite", subjectId: invite.id } as const;
    await recordAdminAction(tx, { ...line, what: "cancelled the invite", at: new Date() });
  });
  return { ok: true, email: invite.email };
};

type Checked = {
  readonly email: string;
  readonly code: string;
  readonly name: string;
  readonly password: string;
};
type Verdict = "ok" | "wrong" | "expired" | "too-many";

/** What the typed code is worth against the invite, counting a wrong try. */
async function judgeCode(
  tx: Executor,
  invite: InviteRow | undefined,
  typedHash: string,
  now: Date,
): Promise<Verdict> {
  if (invite === undefined) return "wrong";
  if (invite.triesLeft <= 0) return "too-many";
  if (invite.codeExpiresAt.getTime() <= now.getTime()) return "expired";
  if (sameHash(invite.codeHash, typedHash)) return "ok";
  const triesLeft = invite.triesLeft - 1;
  await tx.update(adminInvites).set({ triesLeft }).where(eq(adminInvites.id, invite.id));
  return triesLeft === 0 ? "too-many" : "wrong";
}

async function acceptInvite(deps: AccountsDeps, input: Checked): Promise<Verdict | "taken"> {
  const typedHash = hashCode(deps.secret, input.email, input.code);
  return deps.db.transaction(async (tx) => {
    const now = new Date();
    const where = eq(adminInvites.email, input.email);
    const [invite] = await tx.select().from(adminInvites).where(where).for("update");
    const verdict = await judgeCode(tx, invite, typedHash, now);
    if (verdict !== "ok") return verdict;
    if (await emailTaken(tx, input.email)) return "taken";
    await tx.delete(adminInvites).where(where);
    await admitInvitee(tx, input, now);
    return "ok";
  });
}

/** The invited person becomes an Admin, and the record says they joined. */
async function admitInvitee(tx: Executor, input: Checked, now: Date): Promise<void> {
  const id = await insertAdmin(tx, input, now);
  const line = { adminId: id, subject: "admin", subjectId: id, at: now } as const;
  await recordAdminAction(tx, { ...line, what: "joined as an Admin" });
}

/** Join with the invite's code, a name and a password; then this browser is logged in. */
export async function joinAsAdmin(
  deps: AccountsDeps,
  auth: Auth,
  input: unknown,
  context: RequestContext,
): Promise<JoinResult> {
  const checked = joinAdminForm.check(input);
  if (!checked.ok) return { ok: false, reason: "invalid" };
  const limit = ACCOUNT_LIMITS.codeEntry;
  const slow = await slowedDown(deps.limiter, limit, context, checked.data.email);
  if (slow !== null) return slow;
  const verdict = await acceptInvite(deps, checked.data);
  if (verdict !== "ok") return { ok: false, reason: verdict };
  await logInHere(auth, checked.data.email, checked.data.password, context);
  return { ok: true };
}
