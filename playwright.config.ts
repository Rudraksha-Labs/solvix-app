import { defineConfig, devices } from "@playwright/test";

/**
 * Journeys in a real browser (spec, Testing Decisions, seam 3), against the running local stack:
 * `docker compose up -d --build --wait`, then `pnpm test:e2e`. PLAYWRIGHT_BASE_URL points them
 * elsewhere. Run at the two widths every journey is checked at: 1440 and 390 px.
 */
const baseURL = process.env["PLAYWRIGHT_BASE_URL"] ?? "http://localhost:3000";

/**
 * Journeys that tell every Student something (publishing a Test, ticket 18) run after all the
 * others, so a journey that counts one Student's notifications never sees news meant for all.
 */
const BROADCAST = /\.broadcast\.spec\.ts$/;
/**
 * In CI the broadcast journeys also run alone, on a stack of their own (decision 230): no other
 * journey shares that database, so they need not wait for the ordinary ones.
 */
const BROADCAST_AFTER =
  process.env["E2E_BROADCAST_ALONE"] === "1" ? ["admin-session"] : ["desktop", "phone"];
const DESKTOP = { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } };
const PHONE = { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } };

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    // Logs the first Admin in once and keeps the session for the admin journeys, so they do not
    // spend the account's limit on log-in tries (ticket 07).
    { name: "admin-session", testMatch: /admin\.setup\.ts$/ },
    { name: "desktop", use: DESKTOP, testIgnore: BROADCAST, dependencies: ["admin-session"] },
    { name: "phone", use: PHONE, testIgnore: BROADCAST, dependencies: ["admin-session"] },
    {
      name: "broadcast-desktop",
      use: DESKTOP,
      testMatch: BROADCAST,
      dependencies: BROADCAST_AFTER,
    },
    {
      name: "broadcast-phone",
      use: PHONE,
      testMatch: BROADCAST,
      dependencies: BROADCAST_AFTER,
    },
  ],
});
