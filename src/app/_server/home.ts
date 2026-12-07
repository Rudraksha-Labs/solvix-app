import type { AccountUser } from "@/modules/accounts";

/**
 * Where an address with nothing at it sends you (owner, 6 December 2026, decision 150; replaces
 * story 264's "page not found" page): a Student home, an Admin to the admin area's home, and
 * anyone not logged in to log in. Every such address, an unknown one, a record that is not yours
 * and an admin address asked by a non-Admin, answers the same way, so the admin area still
 * cannot be seen to exist (story 178).
 */
export function homeFor(user: Pick<AccountUser, "role"> | null): string {
  if (user === null) return "/login";
  return user.role === "admin" ? "/admin" : "/";
}

/**
 * Whether the address (path and search) is the API's: a program asked, so an /api address with
 * nothing at it answers 404 as before, and is never sent on to a page (decision 150).
 */
export function apiAddress(path: string | null): boolean {
  if (path === null) return false;
  const pathname = path.split("?")[0] ?? "";
  return pathname === "/api" || pathname.startsWith("/api/");
}
