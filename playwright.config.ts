import { defineConfig, devices } from "@playwright/test";

/**
 * Journeys in a real browser (spec, Testing Decisions, seam 3), against the running local stack:
 * `docker compose up -d --build --wait`, then `pnpm test:e2e`. PLAYWRIGHT_BASE_URL points them
 * elsewhere. Run at the two widths every journey is checked at: 1440 and 390 px.
 */
const baseURL = process.env["PLAYWRIGHT_BASE_URL"] ?? "http://localhost:3000";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    { name: "phone", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } },
  ],
});
