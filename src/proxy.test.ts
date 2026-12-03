import { NextRequest } from "next/server";

import { proxy } from "./proxy";

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));

const APP = "http://localhost:3000";

describe("the proxy", () => {
  it("puts a fresh nonce in the page's Content Security Policy and passes it to Next.js", () => {
    const first = proxy(new NextRequest(`${APP}/login`));
    const second = proxy(new NextRequest(`${APP}/login`));
    const policy = first.headers.get("content-security-policy") ?? "";
    expect(policy).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toBe(second.headers.get("content-security-policy"));
    expect(first.headers.get("x-middleware-request-x-nonce")).toBeTruthy();
  });

  it("gives every request a correlation id, on the request and the response", () => {
    const response = proxy(
      new NextRequest(`${APP}/api/health`, { headers: { "x-correlation-id": "chosen-by-client" } }),
    );
    const id = response.headers.get("x-correlation-id") ?? "";
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.headers.get("x-middleware-request-x-correlation-id")).toBe(id);
  });

  it("refuses a change from another origin with 403", async () => {
    const request = new NextRequest(`${APP}/settings`, {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });
    const response = proxy(request);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: { code: "forbidden", message: "This request is not allowed." },
    });
  });

  it("lets a change from its own origin through", () => {
    const request = new NextRequest(`${APP}/settings`, {
      method: "POST",
      headers: { origin: APP },
    });
    expect(proxy(request).status).toBe(200);
  });
});

describe("sending a visitor who is not logged in to log in (story 9)", () => {
  const SESSION = "__Secure-solvix.session_token=token.signature";

  it.each([
    ["/", "/login"],
    ["/tests", "/login?next=%2Ftests"],
    ["/results/3?tab=writing", "/login?next=%2Fresults%2F3%3Ftab%3Dwriting"],
  ])("sends %s to %s, to come back after logging in", (path, login) => {
    const response = proxy(new NextRequest(`${APP}${path}`));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(`${APP}${login}`);
    expect(response.headers.get("x-correlation-id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("lets a request with a session cookie through; the page checks the session itself", () => {
    const response = proxy(new NextRequest(`${APP}/tests`, { headers: { cookie: SESSION } }));
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-request-x-solvix-path")).toBe("/tests");
  });

  it.each([
    "/signup",
    "/login",
    "/login?next=%2Ftests",
    "/confirm-email",
    "/forgot-password",
    "/join-admin",
    "/api/health",
    "/admin",
  ])("lets %s through without a login", (path) => {
    expect(proxy(new NextRequest(`${APP}${path}`)).status).toBe(200);
  });

  it("leaves a change to the server action, which checks the session itself", () => {
    const request = new NextRequest(`${APP}/`, { method: "POST", headers: { origin: APP } });
    expect(proxy(request).status).toBe(200);
  });
});
