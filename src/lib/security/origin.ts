/**
 * Every change is refused unless it comes from the application's own origin (spec, Security).
 * A read (GET, HEAD, OPTIONS) changes nothing and is let through.
 */

const SAFE_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD", "OPTIONS"]);

export type OriginCheck = {
  method: string;
  headers: Headers;
  /** The application's own origin, e.g. `https://solvix.example`. */
  appOrigin: string;
};

export function isChange(method: string): boolean {
  return !SAFE_METHODS.has(method.toUpperCase());
}

/**
 * True when the request may go on: a read, or a change whose Origin is ours. Without an Origin
 * header, only a browser's own `Sec-Fetch-Site: same-origin` is accepted.
 */
export function isSameOrigin(check: OriginCheck): boolean {
  if (!isChange(check.method)) return true;
  const origin = check.headers.get("origin");
  if (origin !== null) return origin === check.appOrigin;
  return check.headers.get("sec-fetch-site") === "same-origin";
}
