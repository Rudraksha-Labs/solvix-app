import { APIError } from "better-auth/api";
import { and, desc, eq, gt, ne } from "drizzle-orm";

import { passwordForm } from "@/lib/forms/student-settings";
import { clientAddress } from "@/lib/security/address";

import type { Auth, AccountsDeps } from "./auth";
import { keepCookies, withCookies, type RequestContext } from "./cookies";
import { ACCOUNT_LIMITS, slowedDown, type SlowDown } from "./limits";
import { sessions } from "./tables";

/**
 * The password and the devices logged in (ticket 12, story 17): change the password with the
 * current one, which logs out every other device and keeps this one; list the devices; log out
 * of the others. Each works on the account of the browser asking, and needs a login.
 */

export type Device = {
  readonly id: string;
  /** "Chrome on Windows", from the browser's own description; never the address. */
  readonly device: string;
  readonly since: Date;
  /** The device asking. */
  readonly current: boolean;
};

export type ChangePasswordResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "invalid" | "wrong" | "log-in" }
  | SlowDown;

export type LogOutOthersResult =
  | { readonly ok: true; readonly loggedOut: number }
  | { readonly ok: false; readonly reason: "log-in" };

const LOG_IN = { ok: false, reason: "log-in" } as const;

const BROWSERS: readonly (readonly [RegExp, string])[] = [
  [/Edg\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/Firefox\/|FxiOS/, "Firefox"],
  [/Chrome\/|CriOS/, "Chrome"],
  [/Safari\//, "Safari"],
];

const SYSTEMS: readonly (readonly [RegExp, string])[] = [
  [/Android/, "Android"],
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Windows/, "Windows"],
  [/Mac OS X|Macintosh/, "Mac"],
  [/CrOS/, "Chromebook"],
  [/Linux/, "Linux"],
];

function firstMatch(text: string, list: readonly (readonly [RegExp, string])[]): string | null {
  return list.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

/** A device in words from the browser's description: "Chrome on Android", "A browser on Mac". */
export function deviceWords(userAgent: string | null): string {
  const text = userAgent ?? "";
  const browser = firstMatch(text, BROWSERS);
  const system = firstMatch(text, SYSTEMS);
  if (system === null) return browser ?? "An unknown device";
  return `${browser ?? "A browser"} on ${system}`;
}

/** This browser's session, or null without a login. */
async function thisSession(
  auth: Auth,
  context: RequestContext,
): Promise<{ readonly token: string; readonly userId: string; readonly email: string } | null> {
  const found = await auth.api.getSession({
    headers: withCookies(context),
    query: { disableRefresh: true },
  });
  if (found === null) return null;
  return { token: found.session.token, userId: found.user.id, email: found.user.email };
}

/** The devices logged in to this browser's account, this one first (story 17). */
export async function devices(
  deps: AccountsDeps,
  auth: Auth,
  context: RequestContext,
): Promise<readonly Device[]> {
  const mine = await thisSession(auth, context);
  if (mine === null) return [];
  const rows = await deps.db
    .select()
    .from(sessions)
    .where(and(eq(sessions.userId, mine.userId), gt(sessions.expiresAt, new Date())))
    .orderBy(desc(sessions.createdAt));
  return rows
    .map((row) => ({
      id: row.id,
      device: deviceWords(row.userAgent),
      since: row.createdAt,
      current: row.token === mine.token,
    }))
    .sort((a, b) => Number(b.current) - Number(a.current));
}

/** End every other session of this browser's account; this one stays (story 17). */
export async function logOutOtherDevices(
  deps: AccountsDeps,
  auth: Auth,
  context: RequestContext,
): Promise<LogOutOthersResult> {
  const mine = await thisSession(auth, context);
  if (mine === null) return LOG_IN;
  const ended = await deps.db
    .delete(sessions)
    .where(and(eq(sessions.userId, mine.userId), ne(sessions.token, mine.token)))
    .returning({ id: sessions.id });
  return { ok: true, loggedOut: ended.length };
}

/** The new session made by a change of password describes this device, as a log-in does. */
async function describeSession(
  deps: AccountsDeps,
  made: string | null,
  context: RequestContext,
): Promise<void> {
  if (made === null) return;
  const device = {
    userAgent: context.headers.get("user-agent"),
    ipAddress: clientAddress(context.headers),
  };
  await deps.db.update(sessions).set(device).where(eq(sessions.token, made));
}

/**
 * Change the password with the current one (story 17): every other device is logged out and this
 * one is logged in again (Better Auth's revokeOtherSessions). Tries are slowed down by account and
 * by address, like logging in. A wrong current password changes nothing.
 */
export async function changePassword(
  deps: AccountsDeps,
  auth: Auth,
  input: unknown,
  context: RequestContext,
): Promise<ChangePasswordResult> {
  const checked = passwordForm.check(input);
  if (!checked.ok) return { ok: false, reason: "invalid" };
  const mine = await thisSession(auth, context);
  if (mine === null) return LOG_IN;
  const slow = await slowedDown(deps.limiter, ACCOUNT_LIMITS.passwordChange, context, mine.email);
  if (slow !== null) return slow;
  try {
    const answer = await auth.api.changePassword({
      body: { ...checked.data, revokeOtherSessions: true },
      headers: withCookies(context),
      returnHeaders: true,
    });
    keepCookies(context.cookies, answer.headers);
    await describeSession(deps, answer.response.token, context);
    return { ok: true };
  } catch (error) {
    if (error instanceof APIError) return { ok: false, reason: "wrong" };
    throw error;
  }
}
