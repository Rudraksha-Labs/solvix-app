import { expect, test } from "@playwright/test";

// The local stack as a new developer gets it (ticket 04): the health address, the two frames,
// the security headers and the refusal of a change from another origin.

test("the health address reports the application, the database and the worker", async ({
  request,
}) => {
  await expect
    .poll(async (): Promise<unknown> => (await request.get("/api/health")).json(), {
      timeout: 90_000,
    })
    .toMatchObject({ status: "ok", app: "ok", database: "ok", worker: { state: "ok" } });
});

test("the sign-up pages have their frame; the admin area sends a visitor to log in", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator("[data-frame=auth]")).toBeVisible();
  await page.goto("/admin");
  await expect(page).toHaveURL((url) => url.pathname === "/login");
  await expect(page.locator("[data-frame=admin]")).toHaveCount(0);
});

test("every page has the security headers and a fresh nonce, and its scripts run", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const response = await page.goto("/login");
  const headers = response?.headers() ?? {};
  expect(headers["content-security-policy"]).toMatch(/'nonce-[^']+'/);
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["strict-transport-security"]).toContain("max-age=");
  expect(headers["x-correlation-id"]).toMatch(/^[0-9a-f-]{36}$/);
  const again = await request.get("/login");
  expect(again.headers()["content-security-policy"]).not.toBe(headers["content-security-policy"]);
  expect(errors.filter((text) => text.includes("Content Security Policy"))).toEqual([]);
});

test("a change from another origin is refused", async ({ request }) => {
  const response = await request.post("/api/health", {
    headers: { origin: "https://evil.example" },
  });
  expect(response.status()).toBe(403);
});
