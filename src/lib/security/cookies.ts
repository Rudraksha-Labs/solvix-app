import { cookies } from "next/headers";
import type { z } from "zod";

/**
 * Cookies are always secure, HTTP-only and same-site (spec, Security), and what a cookie holds
 * is outside input: it is read back through a schema.
 */

export type CookieOptions = {
  readonly httpOnly: true;
  readonly secure: true;
  readonly sameSite: "lax" | "strict";
  readonly path: "/";
  readonly maxAge: number;
};

export function secureCookieOptions(
  maxAgeSeconds: number,
  sameSite: "lax" | "strict" = "lax",
): CookieOptions {
  return { httpOnly: true, secure: true, sameSite, path: "/", maxAge: maxAgeSeconds };
}

export async function setSecureCookie(
  name: string,
  value: string,
  maxAgeSeconds: number,
): Promise<void> {
  const store = await cookies();
  store.set(name, value, secureCookieOptions(maxAgeSeconds));
}

/** The cookie's value when it fits the schema, else null (a wrong cookie is treated as none). */
export async function readCookie<S extends z.ZodType>(
  name: string,
  schema: S,
): Promise<z.output<S> | null> {
  const store = await cookies();
  const result = schema.safeParse(store.get(name)?.value);
  return result.success ? result.data : null;
}

export async function deleteCookie(name: string): Promise<void> {
  const store = await cookies();
  store.delete(name);
}
