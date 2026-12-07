import type { Page } from "@playwright/test";

import { ADMIN_SESSION } from "./support/admin";
import { expect, logIn, newEmail, sentTo, signUp, test } from "./support/accounts";
import { openNotificationsPage } from "./support/notifications";

// Ticket 09: the Student app shell, at 1440 and 390 px (the two projects), against the running
// local stack: the navigation and its sliding outline, the Tier badge, the bell, the profile
// menu, the theme switch, the Help button's place, the credit line, not found, and every width.

const STUDENT_PAGES = [
  "/",
  "/tests",
  "/results",
  "/progress",
  "/notifications",
  "/settings",
  "/tickets",
  "/tiers",
];

/** A new Student, logged in, on Home. */
async function asNewStudent(page: Page): Promise<void> {
  const email = newEmail();
  await signUp(page, email);
  await page.goto("/login");
  await logIn(page, email);
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
}

function mainNav(page: Page): ReturnType<Page["getByRole"]> {
  return page.getByRole("navigation", { name: "Main" });
}

test("the navigation is Home, Tests, Results and Progress, and the maroon outline follows the page", async ({
  page,
}) => {
  await asNewStudent(page);
  const nav = mainNav(page);
  await expect(nav.getByRole("link")).toHaveText(["Home", "Tests", "Results", "Progress"]);
  await expect(nav.getByRole("link", { name: "Premium" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");

  await nav.getByRole("link", { name: "Results" }).click();
  await expect(page).toHaveURL(/\/results$/);
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
  const results = nav.getByRole("link", { name: "Results" });
  await expect(results).toHaveAttribute("aria-current", "page");
  const marker = nav.locator("[data-nav-marker]");
  await expect
    .poll(async () => {
      const [mark, tab] = await Promise.all([marker.boundingBox(), results.boundingBox()]);
      return mark !== null && tab !== null && Math.abs(mark.x - tab.x) < 1;
    })
    .toBe(true);
  // an outline, never a fill (decision 79)
  await expect(results).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});

test("on a page with no tab of its own the outline is hidden, even on a fresh load", async ({
  page,
}) => {
  await asNewStudent(page);
  await page.goto("/notifications");
  await expect(mainNav(page).locator("[data-nav-marker]")).toHaveCSS("opacity", "0");
  await page.goto("/tests");
  await expect(mainNav(page).locator("[data-nav-marker]")).toHaveCSS("opacity", "1");
});

test("the top bar: the Tier badge opens the Tiers page, the bell Notifications, and the profile menu holds Settings, My tickets and Log out", async ({
  page,
}) => {
  await asNewStudent(page);
  // The free Tier's name is a Setting (an admin journey may rename it for a moment).
  const badge = page.getByRole("link", { name: /^Your Tier: .+\. See Tiers$/ });
  await expect(badge).toBeVisible();
  const tierName = (await badge.innerText()).trim();
  await badge.click();
  await expect(page.getByRole("heading", { name: "Tiers", level: 1 })).toBeVisible();
  await expect(
    page.getByRole("main").getByRole("region", { name: `${tierName}, your Tier` }),
  ).toBeVisible();

  await openNotificationsPage(page);

  const profile = page.getByLabel("Profile: Sita Gurung");
  await profile.click();
  const menu = page.locator("details[open]");
  await expect(menu.getByText(tierName, { exact: true })).toHaveCount(0);
  await menu.getByRole("link", { name: "My tickets" }).click();
  await expect(page.getByRole("heading", { name: "My tickets" })).toBeVisible();

  await profile.click();
  await page.keyboard.press("Escape");
  await expect(page.locator("details[open]")).toHaveCount(0);
  await expect(profile).toBeFocused();

  await profile.click();
  await page.locator("details[open]").getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();

  await profile.click();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("the light and dark switch is remembered on the next page, and the ripple leaves no flicker class behind", async ({
  page,
}) => {
  await asNewStudent(page);
  const html = page.locator("html");
  const toDark = page.getByRole("button", { name: "Switch to dark theme" });
  if ((await toDark.count()) === 0)
    await page.getByRole("button", { name: "Switch to light theme" }).click();
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(html).not.toHaveClass(/theme-switching/);
  await mainNav(page).getByRole("link", { name: "Tests" }).click();
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Switch to light theme" })).toBeVisible();
});

test("the credit line is only on Home and Settings, last and at the bottom", async ({ page }) => {
  await asNewStudent(page);
  for (const route of STUDENT_PAGES) {
    await page.goto(route);
    const credit = page.locator("main footer");
    if (route === "/" || route === "/settings") {
      await expect(credit, route).toContainText("All rights reserved.");
      await expect(credit, route).toContainText("A product of Rudraksha Labs");
      const box = await credit.boundingBox();
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      expect(box !== null && box.y + box.height <= height, route).toBe(true);
      expect(box !== null && box.y > (page.viewportSize()?.height ?? 0) / 2, route).toBe(true);
    } else {
      await expect(credit, route).toHaveCount(0);
    }
  }
});

test("an address with no page sends a Student home, and a visitor to log in", async ({
  page,
  browser,
  baseURL,
}) => {
  await asNewStudent(page);
  await page.goto("/no-such-page");
  await sentTo(page, "/");
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  const visitor = await browser.newPage(baseURL === undefined ? {} : { baseURL });
  await visitor.goto("/no-such-page");
  await sentTo(visitor, "/login");
  await visitor.close();
});

test("every Student page asks a visitor to log in first", async ({ page }) => {
  for (const route of STUDENT_PAGES.slice(1)) {
    await page.goto(route);
    await expect(page, route).toHaveURL(
      (url) => url.pathname === "/login" && url.searchParams.get("next") === route,
    );
  }
});

test.describe(() => {
  test.use({ storageState: ADMIN_SESSION });

  test("an Admin opening a Student page goes to the admin area", async ({ page }) => {
    for (const route of STUDENT_PAGES) {
      await page.goto(route);
      await expect(page, route).toHaveURL(/\/admin$/);
      await expect(mainNav(page)).toHaveCount(0);
    }
  });
});

test("every Student page fits every width: no sideways scroll, 44 px targets", async ({ page }) => {
  test.setTimeout(120_000); // eight pages at five widths
  await asNewStudent(page);
  for (const width of [1440, 1024, 820, 390, 360]) {
    await page.setViewportSize({ width, height: 800 });
    for (const route of STUDENT_PAGES) {
      await page.goto(route);
      await expect(page.locator("main h1")).toBeVisible();
      const where = `${route} at ${String(width)} px`;
      const sideways = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(sideways, where).toBe(false);
      const small = await page.evaluate(
        () =>
          [
            ...document.querySelectorAll(
              'header a:not([href="#main"]), header button, header summary, nav a',
            ),
          ]
            .map((element) => element.getBoundingClientRect())
            .filter((box) => box.width > 0 && (box.width < 43.5 || box.height < 43.5)).length,
      );
      expect(small, where).toBe(0);
    }
  }
});

test("on a phone the bar is at the bottom and on a computer in the top bar", async ({ page }) => {
  await asNewStudent(page);
  await page.setViewportSize({ width: 390, height: 800 });
  const phone = await mainNav(page).boundingBox();
  expect(phone !== null && phone.y + phone.height >= 799).toBe(true);
  await page.setViewportSize({ width: 1440, height: 800 });
  const wide = await mainNav(page).boundingBox();
  expect(wide !== null && wide.y < 80).toBe(true);
});
