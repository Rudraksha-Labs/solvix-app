import "server-only";

import { z } from "zod";

import { deleteCookie, readCookie, setSecureCookie } from "@/lib/security";

/**
 * The address just signed up with, kept for the confirm page (story 5) for as long as its code
 * works. It is what the visitor typed, the same whether or not the address already had an
 * account (story 8); it logs no one in.
 */
const PENDING_EMAIL = "solvix_pending_email";
const THIRTY_MINUTES_SECONDS = 30 * 60;

export async function rememberPendingEmail(email: string): Promise<void> {
  await setSecureCookie(PENDING_EMAIL, email, THIRTY_MINUTES_SECONDS);
}

export async function pendingEmail(): Promise<string | null> {
  return readCookie(PENDING_EMAIL, z.email().max(254));
}

export async function forgetPendingEmail(): Promise<void> {
  await deleteCookie(PENDING_EMAIL);
}
