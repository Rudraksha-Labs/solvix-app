import { isIP } from "node:net";

/**
 * The network address a request came from, for limiting tries (spec, Security). In production
 * every request arrives through the Cloudflare Tunnel, which sets cf-connecting-ip (ADR 0002);
 * on the local stack the first x-forwarded-for address stands in. Anything that is not an
 * address is "unknown", so what a browser sent is never used as it came.
 */
export function clientAddress(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const candidate = headers.get("cf-connecting-ip")?.trim() ?? forwarded ?? "";
  return isIP(candidate) === 0 ? "unknown" : candidate;
}
