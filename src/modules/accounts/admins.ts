import { and, asc, eq } from "drizzle-orm";

import { recordAdminAction } from "@/lib/admin-actions";
import type { Database, Transaction } from "@/lib/db";
import { adminIdForm } from "@/lib/forms/admins";

import type { AccountUser } from "./accounts";
import { actingAdmin, type AdminCall } from "./acting-admin";
import type { AdminChangeResult, AdminNotFound } from "./results";
import { adminInvites, sessions, users } from "./tables";

/**
 * The Admins page (stories 176 and 177): every Admin and every invite, each Invited, Active or
 * Deactivated, and deactivating or reactivating an Admin. An Admin is never deactivated by
 * themselves and the last active Admin never is, even when two Admins act at the same moment.
 * Deactivating ends every session at once.
 */

export type AdminState = "invited" | "active" | "deactivated";

export type AdminListItem = {
  /** The Admin's account id, or the invite's id. */
  readonly id: string;
  readonly kind: "admin" | "invite";
  /** Null for an invite: the person chooses their own name when they join. */
  readonly name: string | null;
  readonly email: string;
  readonly state: AdminState;
  /** The Admin looking at the list. */
  readonly you: boolean;
  /** Why Deactivate is off for this active Admin, or null when it may be pressed. */
  readonly deactivateBlocked: "yourself" | "last-active" | null;
};

export type AdminList =
  { readonly ok: true; readonly admins: readonly AdminListItem[] } | AdminNotFound;

type AdminRow = { id: string; name: string; email: string; active: boolean };

function blocked(
  row: AdminRow,
  actor: AccountUser,
  activeCount: number,
): AdminListItem["deactivateBlocked"] {
  if (!row.active) return null;
  if (row.id === actor.id) return "yourself";
  return activeCount <= 1 ? "last-active" : null;
}

function adminItem(row: AdminRow, actor: AccountUser, activeCount: number): AdminListItem {
  return {
    id: row.id,
    kind: "admin",
    name: row.name,
    email: row.email,
    state: row.active ? "active" : "deactivated",
    you: row.id === actor.id,
    deactivateBlocked: blocked(row, actor, activeCount),
  };
}

const ADMIN_FIELDS = { id: users.id, name: users.name, email: users.email, active: users.active };

export async function listAdmins(db: Database, actor: AccountUser): Promise<AdminList> {
  if (!(await actingAdmin(db, actor))) return { ok: false, reason: "not-found" };
  const [admins, invites] = await Promise.all([
    db
      .select(ADMIN_FIELDS)
      .from(users)
      .where(eq(users.role, "admin"))
      .orderBy(asc(users.createdAt)),
    db.select().from(adminInvites).orderBy(asc(adminInvites.createdAt)),
  ]);
  const activeCount = admins.filter((row) => row.active).length;
  const invited = invites.map((row): AdminListItem => ({
    ...{ id: row.id, kind: "invite", name: null, email: row.email, state: "invited" },
    ...{ you: false, deactivateBlocked: null },
  }));
  return {
    ok: true,
    admins: [...admins.map((row) => adminItem(row, actor, activeCount)), ...invited],
  };
}

/** Every active Admin, locked until the transaction ends, so two changes never cross. */
async function lockActiveAdmins(tx: Transaction): Promise<readonly string[]> {
  const where = and(eq(users.role, "admin"), eq(users.active, true));
  const rows = await tx.select({ id: users.id }).from(users).where(where).for("update");
  return rows.map((row) => row.id);
}

async function targetAdmin(tx: Transaction, input: unknown): Promise<AdminRow | null> {
  const checked = adminIdForm.check(input);
  if (!checked.ok) return null;
  const where = and(eq(users.id, checked.data.adminId), eq(users.role, "admin"));
  const [row] = await tx.select(ADMIN_FIELDS).from(users).where(where);
  return row ?? null;
}

async function setActive(tx: Transaction, actor: AccountUser, target: AdminRow, active: boolean) {
  await tx.update(users).set({ active, updatedAt: new Date() }).where(eq(users.id, target.id));
  if (!active) await tx.delete(sessions).where(eq(sessions.userId, target.id));
  const line = {
    adminId: actor.id,
    subject: "admin",
    subjectId: target.id,
    at: new Date(),
  } as const;
  await recordAdminAction(tx, { ...line, what: active ? "reactivated" : "deactivated" });
}

export const deactivateAdmin: AdminCall<AdminChangeResult> = (deps, actor, input) =>
  deps.db.transaction(async (tx): Promise<AdminChangeResult> => {
    const active = await lockActiveAdmins(tx);
    if (!active.includes(actor.id)) return { ok: false, reason: "not-found" };
    const target = await targetAdmin(tx, input);
    if (target === null) return { ok: false, reason: "not-found" };
    if (target.id === actor.id) return { ok: false, reason: "yourself" };
    if (!target.active) return { ok: true, name: target.name };
    if (active.filter((id) => id !== target.id).length === 0)
      return { ok: false, reason: "last-active" };
    await setActive(tx, actor, target, false);
    return { ok: true, name: target.name };
  });

export const reactivateAdmin: AdminCall<AdminChangeResult> = (deps, actor, input) =>
  deps.db.transaction(async (tx): Promise<AdminChangeResult> => {
    if (!(await actingAdmin(tx, actor))) return { ok: false, reason: "not-found" };
    const target = await targetAdmin(tx, input);
    if (target === null) return { ok: false, reason: "not-found" };
    if (!target.active) await setActive(tx, actor, target, true);
    return { ok: true, name: target.name };
  });
