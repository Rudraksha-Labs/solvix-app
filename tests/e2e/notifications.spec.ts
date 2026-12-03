import type { Page } from "@playwright/test";

import { expect, logIn, newEmail, signUp, test } from "./support/accounts";
import {
  notifyStudent,
  openNotificationsPage,
  runAllowanceRestarted,
  theBell,
} from "./support/notifications";

// Ticket 11 (stories 48 to 50): the bell with its unread count, the panel on a computer, the
// Notifications page, opening one, "Mark all as read", and the monthly "started again" news
// written by the worker. At 1440 and 390 px (the two projects), against the local stack.

const NEWS = {
  kind: "marking",
  title: "Your Writing result is ready",
  text: "Academic Writing 1 has been marked.",
  link: "/results",
} as const;
const NEWS_NAME = /Your Writing result is ready/;

/** A new Student, logged in on Home; answers their email. */
async function asNewStudent(page: Page): Promise<string> {
  const email = newEmail();
  await signUp(page, email);
  await page.goto("/login");
  await logIn(page, email);
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  return email;
}

/** A new Student with one unread notification, its count on the bell. */
async function withNews(page: Page): Promise<void> {
  await notifyStudent(await asNewStudent(page), NEWS);
  await page.reload();
  await expect(theBell(page)).toHaveAttribute("aria-label", "Notifications, 1 unread");
}

function newsRow(page: Page): ReturnType<Page["getByRole"]> {
  return page.getByRole("main").getByRole("link", { name: NEWS_NAME });
}

test("opening a notification marks it read and goes where it points", async ({ page }) => {
  await withNews(page);
  await openNotificationsPage(page);
  await expect(newsRow(page)).toContainText("New, unread");
  await expect(newsRow(page)).toContainText("Marking · Today,");
  await expect(newsRow(page)).toContainText(NEWS.text);
  await expect(page.getByRole("status").filter({ hasText: "1 unread" })).toBeVisible();
  await newsRow(page).click();
  await expect(page).toHaveURL(/\/results$/);
  await expect(theBell(page)).toHaveAttribute("aria-label", "Notifications, none unread");

  await openNotificationsPage(page);
  await expect(newsRow(page)).not.toContainText("New");
  await expect(page.getByText("Everything here is read")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark all as read" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await page.getByRole("link", { name: "Unread", exact: true }).click();
  await expect(page).toHaveURL(/\?show=unread$/);
  await expect(page.getByRole("heading", { name: "You are all caught up" })).toBeVisible();
});

test("Mark all as read empties the bell's count", async ({ page }) => {
  await withNews(page);
  await openNotificationsPage(page);
  await page.getByRole("link", { name: "Unread (1)", exact: true }).click();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(theBell(page)).toHaveAttribute("aria-label", "Notifications, none unread");
  await expect(page.getByRole("heading", { name: "You are all caught up" })).toBeVisible();
});

test("on a computer the bell opens a panel with the latest and See all", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "the panel is for a computer");
  await withNews(page);
  await theBell(page).click();
  const panel = page.getByRole("region", { name: "Latest notifications" });
  await expect(panel.getByRole("link", { name: NEWS_NAME })).toBeVisible();
  await expect(panel.getByRole("link", { name: "See all" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(theBell(page)).toBeFocused();
  await theBell(page).click();
  await panel.getByRole("link", { name: NEWS_NAME }).click();
  await expect(page).toHaveURL(/\/results$/);
  await expect(theBell(page)).toHaveAttribute("aria-label", "Notifications, none unread");
});

test("on a phone the bell opens the page", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "a phone goes straight to the page");
  await asNewStudent(page);
  await theBell(page).click();
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(theBell(page)).toHaveAttribute("aria-current", "page");
});

test("the page refuses an address it does not know", async ({ page }) => {
  await asNewStudent(page);
  // The frame has already streamed, so the answer is the not-found page inside it.
  await page.goto("/notifications?show=everything");
  await expect(page.getByRole("heading", { name: "This piece is missing" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Notifications", level: 1 })).toHaveCount(0);
});

test("a visitor is asked to log in first", async ({ page }) => {
  await page.goto("/notifications");
  await expect(page).toHaveURL(/\/login/);
});

test("the page fits every width in light and dark: no sideways scroll, 44 px targets", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await withNews(page);
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    for (const width of [1440, 1024, 820, 390, 360]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/notifications");
      await expect(newsRow(page)).toBeVisible();
      const where = `${theme} at ${String(width)} px`;
      const sideways = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(sideways, where).toBe(false);
      const small = await page.evaluate(
        () =>
          [...document.querySelectorAll("main a, main button")]
            .map((element) => element.getBoundingClientRect())
            .filter((box) => box.width > 0 && (box.width < 43.5 || box.height < 43.5)).length,
      );
      expect(small, where).toBe(0);
    }
  }
});

// The monthly job tells every Student on the stack, so the empty page is seen before it runs, in
// one group, in one project.
test.describe("the monthly news", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeEach(({ browserName }, testInfo) => {
    expect(browserName).toBe("chromium");
    test.skip(testInfo.project.name !== "desktop", "the job reaches every Student: run it once");
  });

  test("a new Student has a quiet bell and a friendly empty page, at both widths", async ({
    page,
  }) => {
    await asNewStudent(page);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      await expect(theBell(page)).toHaveAttribute("aria-label", "Notifications, none unread");
      await openNotificationsPage(page);
      await expect(page.getByRole("heading", { name: "Nothing to tell you yet" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Mark all as read" })).toHaveCount(0);
    }
    await page.getByRole("link", { name: "Open the Tests" }).click();
    await expect(page).toHaveURL(/\/tests$/);
  });

  test("on the first of the month every Student is told their allowance started again", async ({
    page,
  }) => {
    await asNewStudent(page);
    await runAllowanceRestarted();
    await expect
      .poll(
        async () => {
          await page.reload();
          return theBell(page).getAttribute("aria-label");
        },
        { timeout: 20_000 },
      )
      .toBe("Notifications, 1 unread");
    await openNotificationsPage(page);
    const row = page.getByRole("main").getByRole("link", { name: /A new month has started/ });
    await expect(row).toContainText("Monthly Allowance · Today,");
    await expect(row).toContainText("Your Monthly Allowance has started again.");
    await row.click();
    await expect(page).toHaveURL(/\/tests$/);
  });
});
