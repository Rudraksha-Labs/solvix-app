import type { APIResponse, Page } from "@playwright/test";

import { asVisitor, codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION } from "./support/admin";

// Ticket 44 (spec, Security): the security headers on every kind of reply, a change from another
// origin refused wherever it is sent, no page breaking its own Content Security Policy, and
// errors that answer briefly and safely, with no stack trace.

const ELSEWHERE = "https://evil.example";

// The policy journeys open about ten pages each.
test.describe.configure({ timeout: 120_000 });
const FIXED_HEADERS = {
  "strict-transport-security": /max-age=\d+/,
  "x-content-type-options": /^nosniff$/,
  "x-frame-options": /^DENY$/,
  "referrer-policy": /^strict-origin-when-cross-origin$/,
  "permissions-policy": /camera=\(\)/,
};

function expectFixedHeaders(response: APIResponse, what: string): void {
  const headers = response.headers();
  for (const [name, shape] of Object.entries(FIXED_HEADERS))
    expect(headers[name], `${name} on ${what}`).toMatch(shape);
  expect(headers["x-powered-by"], what).toBeUndefined();
}

/** The address of one of the page's own scripts, a static file. */
async function aScript(page: Page): Promise<string> {
  await page.goto("/login");
  return (await page.locator("script[src]").first().getAttribute("src")) ?? "/";
}

test("every kind of reply has the security headers", async ({ request, page }) => {
  const login = await request.get("/login");
  const replies: [string, APIResponse][] = [
    ["a page", login],
    ["the health address", await request.get("/api/health")],
    ["a script", await request.get(await aScript(page))],
    ["a missing page", await request.get("/no-such-page")],
    ["a page asking to log in", await request.get("/progress", { maxRedirects: 0 })],
    ["a refused change", await request.post("/login", { headers: { origin: ELSEWHERE } })],
    ["an upload address", await request.post("/api/uploads/proofs", { data: "x" })],
  ];
  replies.forEach(([what, reply]) => {
    expectFixedHeaders(reply, what);
  });
  const policy = login.headers()["content-security-policy"] ?? "";
  expect(policy).toContain("default-src 'self'");
  expect(policy).toMatch(
    /frame-src https:\/\/www\.youtube-nocookie\.com https:\/\/www\.youtube\.com/,
  );
  expect(policy).not.toContain("unsafe-inline");
});

test("a change from another origin is refused everywhere", async ({ request }) => {
  const sent = [
    request.post("/login", { headers: { origin: ELSEWHERE } }),
    request.post("/tests", { headers: { origin: ELSEWHERE, "next-action": "0".repeat(42) } }),
    request.post("/api/uploads/screenshots", {
      headers: { origin: ELSEWHERE, "content-type": "image/png" },
      data: "x",
    }),
    request.post("/api/admin/uploads/tests?name=a.zip", {
      headers: { origin: ELSEWHERE, "content-type": "application/zip" },
      data: "x",
    }),
    request.post("/login", { headers: { "sec-fetch-site": "cross-site" } }),
  ];
  const statuses = (await Promise.all(sent)).map((reply) => reply.status());
  expect(statuses).toEqual([403, 403, 403, 403, 403]);
});

test("errors answer briefly and safely, with no stack trace", async ({ request }) => {
  const replies = await Promise.all([
    request.get("/api/premium-requests/not-an-id/proof"),
    request.get("/api/support-tickets/ST-0/screenshot"),
    request.get("/api/admin/tests/not-an-id/download"),
    request.post("/api/uploads/proofs", { data: "x" }),
    request.get("/api/nothing-here"),
  ]);
  for (const reply of replies) {
    const body = await reply.text();
    expect(reply.status()).toBeGreaterThanOrEqual(400);
    expect(body).not.toMatch(/\n\s+at |node_modules|\/app\/|\.ts:\d+|Error: /);
  }
  const json: unknown = await replies[0].json();
  expect(JSON.stringify(json).length).toBeLessThan(200);
  expect(json).toMatchObject({ error: { code: expect.any(String), message: expect.any(String) } });
});

/** Opens each page and answers what broke its Content Security Policy. */
async function policyErrors(page: Page, addresses: readonly string[]): Promise<string[]> {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().includes("Content Security Policy"))
      errors.push(`${page.url()}: ${message.text().slice(0, 120)}`);
  });
  for (const address of addresses) {
    await page.goto(address);
    await page.waitForLoadState("load");
  }
  return errors;
}

test("no Student page breaks its Content Security Policy", async ({ page, request }) => {
  await asVisitor(page);
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible({
    timeout: 15_000,
  });
  const pages = ["/", "/tests", "/results", "/progress", "/notifications", "/settings", "/tiers"];
  expect(await policyErrors(page, [...pages, "/tickets", "/tiers/request?tier=1"])).toEqual([]);
});

test("no admin page breaks its Content Security Policy", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    storageState: ADMIN_SESSION,
    ...(baseURL === undefined ? {} : { baseURL }),
  });
  const page = await context.newPage();
  const pages = ["/admin", "/admin/students", "/admin/tests", "/admin/requests", "/admin/links"];
  const more = ["/admin/consultancies", "/admin/marking", "/admin/support", "/admin/settings"];
  expect(await policyErrors(page, [...pages, ...more, "/admin/admins"])).toEqual([]);
  await context.close();
});

test("the tab shows the Solvix mark to anyone, logged in or not", async ({ page, request }) => {
  await asVisitor(page);
  await page.goto("/login");
  const href = await page.locator('link[rel="icon"]').first().getAttribute("href");
  expect(href).toMatch(/^\/icon\.svg/);
  const icon = await request.get(href ?? "", { maxRedirects: 0 });
  expect(icon.status()).toBe(200);
  expect(icon.headers()["content-type"]).toContain("image/svg+xml");
});
