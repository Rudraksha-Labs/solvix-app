import { getSessionCookie } from "better-auth/cookies";

import { safeNext } from "@/lib/forms/accounts";

/**
 * Which addresses need a login (story 9), and where a visitor who is not logged in is sent: to
 * log in, and back to the page afterwards. The proxy checks only that a session cookie is there;
 * the page checks the session itself on the server.
 */

/** The first part of the session cookie's name (Better Auth adds "__Secure-" and ".session_token"). */
export const SESSION_COOKIE_PREFIX = "solvix";

/** A session cookie is there; whether it is valid is for the page to check on the server. */
export function hasSessionCookie(headers: Headers): boolean {
  return getSessionCookie(headers, { cookiePrefix: SESSION_COOKIE_PREFIX }) !== null;
}

/** The page's path and search, passed by the proxy to the page so it can send the visitor back. */
export const PATH_HEADER = "x-solvix-path";

const OPEN_PAGES: ReadonlySet<string> = new Set([
  "/signup",
  "/login",
  "/confirm-email",
  "/forgot-password",
  "/join-admin",
]);

export function needsLogin(pathname: string): boolean {
  if (OPEN_PAGES.has(pathname)) return false;
  // Route handlers answer for themselves; every admin address answers "not found" to anyone who
  // is not an Admin, never a log-in page (ticket 08).
  if (pathname.startsWith("/api/") || pathname === "/admin" || pathname.startsWith("/admin/"))
    return false;
  return true;
}

export function loginAddress(pathAndSearch: string): string {
  const next = safeNext(pathAndSearch);
  return next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`;
}

/** Who may use the Student side: a Student; an Admin goes to the admin area; no one logs in. */
export function studentSideAccess(
  user: { readonly role: "student" | "admin" } | null,
): "allowed" | "log-in" | "admin-area" {
  if (user === null) return "log-in";
  return user.role === "student" ? "allowed" : "admin-area";
}
