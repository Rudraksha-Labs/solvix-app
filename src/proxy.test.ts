import { NextRequest } from "next/server";

import { proxy } from "./proxy";

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));

const APP = "http://localhost:3000";

describe("the proxy", () => {
  it("puts a fresh nonce in the page's Content Security Policy and passes it to Next.js", () => {
    const first = proxy(new NextRequest(`${APP}/`));
    const second = proxy(new NextRequest(`${APP}/`));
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
