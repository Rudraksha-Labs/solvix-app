/**
 * The security headers on every response (spec, Security; ticket 04): a strict Content Security
 * Policy with a nonce per request, HSTS, no framing, no type sniffing, a strict referrer policy
 * and a permissions policy. YouTube's player and the file store are the only outside sources.
 */

export const NONCE_HEADER = "x-nonce";

/** YouTube's embedded player (ADR 0005), without cookies. */
const YOUTUBE_FRAMES = "https://www.youtube-nocookie.com https://www.youtube.com";
const TWO_YEARS_SECONDS = 63_072_000;

/**
 * The one style attribute React writes itself: a part of a page streamed late inside an SVG
 * waits in `<svg aria-hidden="true" style="display:none">` (an HTML part uses `hidden`). Only
 * this exact value is allowed, by its hash; no other inline style is (decision 191).
 */
const REACT_STREAMED_SVG = "'unsafe-hashes' 'sha256-aqNNdDLnnrDOnTNdkJpYlAxKVJtLt9CtFLklmInuUAE='";

export type PolicyOptions = {
  nonce: string;
  /** The file store's origin (R2, or MinIO locally): signed uploads and downloads go there. */
  storageOrigin: string;
  /** Development needs 'unsafe-eval' for React's error overlay; production never does. */
  development: boolean;
  /** Served over HTTPS: every plain-HTTP address in a page is upgraded. Not on local HTTP. */
  https: boolean;
};

export function contentSecurityPolicy(options: PolicyOptions): string {
  const evalInDev = options.development ? " 'unsafe-eval'" : "";
  const store = options.storageOrigin;
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${options.nonce}' 'strict-dynamic'${evalInDev}`,
    `style-src 'self' 'nonce-${options.nonce}' ${REACT_STREAMED_SVG}`,
    `img-src 'self' blob: data: ${store}`,
    `media-src 'self' blob: ${store}`,
    `connect-src 'self' ${store}`,
    "font-src 'self'",
    `frame-src ${YOUTUBE_FRAMES}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(options.https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

/** The headers that are the same on every response, static files included. */
export const STATIC_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "Strict-Transport-Security": `max-age=${String(TWO_YEARS_SECONDS)}; includeSubDomains`,
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy":
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
};

/** A fresh, unguessable nonce for one response. */
export function newNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString("base64");
}
