import "server-only";

import { z } from "zod";

import { deleteCookie, readCookie, setSecureCookie } from "@/lib/security";

/**
 * Addresses kept between two pages for as long as their code works (30 minutes), in a secure,
 * HTTP-only cookie: the one just signed up with, for the confirm page (story 5), and the one a
 * reset code was asked for, for the second step of Forgot password (story 12). Each is what the
 * visitor typed, the same whether or not the address has an account (story 8); it logs no one in.
 */
const PENDING_EMAIL = "solvix_pending_email";
const RESET_EMAIL = "solvix_reset_email";
const THIRTY_MINUTES_SECONDS = 30 * 60;
const emailCookie = z.email().max(254);

export async function rememberPendingEmail(email: string): Promise<void> {
  await setSecureCookie(PENDING_EMAIL, email, THIRTY_MINUTES_SECONDS);
}

export async function pendingEmail(): Promise<string | null> {
  return readCookie(PENDING_EMAIL, emailCookie);
}

export async function forgetPendingEmail(): Promise<void> {
  await deleteCookie(PENDING_EMAIL);
}

export async function rememberResetEmail(email: string): Promise<void> {
  await setSecureCookie(RESET_EMAIL, email, THIRTY_MINUTES_SECONDS);
}

export async function resetEmail(): Promise<string | null> {
  return readCookie(RESET_EMAIL, emailCookie);
}

export async function forgetResetEmail(): Promise<void> {
  await deleteCookie(RESET_EMAIL);
}
