import { parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";

/**
 * The cookies of one browser, as a port: the application passes Next.js's cookie store, tests a
 * jar in memory. Accounts reads the session cookie from it and writes the cookies Better Auth
 * sets (HTTP-only, secure, same-site; spec, Security).
 */

export type CookieOptions = {
  readonly maxAge?: number | undefined;
  readonly expires?: Date | undefined;
  readonly path?: string | undefined;
  readonly secure?: boolean | undefined;
  readonly httpOnly?: boolean | undefined;
  readonly sameSite?: "strict" | "lax" | "none" | undefined;
};

export type StoredCookie = {
  readonly name: string;
  readonly value: string;
  readonly options: CookieOptions;
};

export type CookieJar = {
  readonly all: () => readonly StoredCookie[];
  readonly set: (name: string, value: string, options: CookieOptions) => void;
};

/** One browser's request: its headers, its cookies and the request's correlation id. */
export type RequestContext = {
  readonly headers: Headers;
  readonly cookies: CookieJar;
  readonly correlationId: string;
};

/** Cookies kept in memory, as a browser keeps them: a cookie set to expire is dropped. */
export function memoryCookieJar(initial: readonly StoredCookie[] = []): CookieJar {
  const kept = new Map(initial.map((cookie) => [cookie.name, cookie]));
  return {
    all: () => [...kept.values()],
    set: (name, value, options) => {
      if (options.maxAge === 0 || value === "") kept.delete(name);
      else kept.set(name, { name, value, options });
    },
  };
}

/** The request's headers with the browser's cookies, for Better Auth to read the session. */
export function withCookies(context: RequestContext): Headers {
  const headers = new Headers(context.headers);
  const pairs = context.cookies.all().map((cookie) => `${cookie.name}=${cookie.value}`);
  if (pairs.length > 0) headers.set("cookie", pairs.join("; "));
  else headers.delete("cookie");
  return headers;
}

/** Keep the cookies a Better Auth answer sets. */
export function keepCookies(jar: CookieJar, answer: Headers): void {
  const header = answer.get("set-cookie");
  if (header === null) return;
  parseSetCookieHeader(header).forEach((attributes, name) => {
    if (name !== "") jar.set(name, attributes.value, toCookieOptions(attributes));
  });
}
