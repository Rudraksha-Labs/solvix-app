import { NextResponse, type NextRequest } from "next/server";

import { appOrigin, getEnv } from "@/lib/env";
import { appLogger, CORRELATION_HEADER, newCorrelationId } from "@/lib/logger";
import { contentSecurityPolicy, newNonce, NONCE_HEADER } from "@/lib/security/headers";
import { hasSessionCookie, loginAddress, needsLogin, PATH_HEADER } from "@/lib/security/login";
import { isChange, isSameOrigin } from "@/lib/security/origin";

/**
 * Runs before every request (TRD, Request flow): gives it a correlation id, refuses a change that
 * does not come from the application's own origin, sends a visitor with no session cookie from a
 * page that needs a login to log in, and sets a Content Security Policy with a fresh nonce. The
 * headers that never change are set in next.config.ts for every response.
 */

const HEALTH_PATH = "/api/health";

function refuse(correlationId: string): NextResponse {
  const response = NextResponse.json(
    { error: { code: "forbidden", message: "This request is not allowed." } },
    { status: 403 },
  );
  response.headers.set(CORRELATION_HEADER, correlationId);
  return response;
}

function policyFor(nonce: string): string {
  const env = getEnv();
  const storageOrigin = new URL(env.STORAGE_ENDPOINT).origin;
  return contentSecurityPolicy({
    nonce,
    storageOrigin,
    development: env.NODE_ENV === "development",
    https: new URL(env.APP_URL).protocol === "https:",
  });
}

function logRequest(request: NextRequest, correlationId: string): void {
  const fields = { method: request.method, path: request.nextUrl.pathname };
  const logger = appLogger().withCorrelationId(correlationId);
  if (request.nextUrl.pathname === HEALTH_PATH) logger.debug("request", fields);
  else logger.info("request", fields);
}

/** A page that needs a login, opened without a session cookie, goes to log in and comes back. */
function toLogin(request: NextRequest, correlationId: string): NextResponse | null {
  const { pathname, search } = request.nextUrl;
  if (isChange(request.method) || !needsLogin(pathname) || hasSessionCookie(request.headers))
    return null;
  const response = NextResponse.redirect(new URL(loginAddress(pathname + search), request.url));
  response.headers.set(CORRELATION_HEADER, correlationId);
  return response;
}

export function proxy(request: NextRequest): NextResponse {
  const correlationId = newCorrelationId();
  logRequest(request, correlationId);
  if (!isSameOrigin({ method: request.method, headers: request.headers, appOrigin: appOrigin() })) {
    appLogger()
      .withCorrelationId(correlationId)
      .warn("refused a change from another origin", { reason: "origin" });
    return refuse(correlationId);
  }
  return toLogin(request, correlationId) ?? withPolicy(request, correlationId);
}

/** The request goes on, with its correlation id, a fresh nonce and its policy. */
function withPolicy(request: NextRequest, correlationId: string): NextResponse {
  const nonce = newNonce();
  const policy = policyFor(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(CORRELATION_HEADER, correlationId);
  requestHeaders.set(NONCE_HEADER, nonce);
  requestHeaders.set(PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search);
  requestHeaders.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set(CORRELATION_HEADER, correlationId);
  return response;
}

export const config = {
  // Everything but Next.js's own static files, which get the fixed headers from next.config.ts,
  // and the upload addresses (ticket 17): the proxy would buffer their bodies and cut them at
  // 10 MB, so defineUploadRoute refuses another origin and logs them itself. The tab's icon, the
  // Solvix mark (app/icon.svg), is open to everyone, logged in or not.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|api/admin/uploads/).*)"],
};
