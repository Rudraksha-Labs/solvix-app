import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { ADMIN_SESSION, withBase } from "./support/admin";
import { asVisitor, codeFor, expect, newEmail, signUp, test } from "./support/accounts";

// Ticket 43 (stories 174, 180 and 181; decision 128; prototype: Admin, Overview), against the
// running local stack at 1440 and 390 px: an Admin lands on the Overview, which shows one row of
// seven figures, each opening its list (open tickets marked as needing an Admin), then "Needs you
// today", whose support ticket row opens the oldest open ticket. Nothing else is on the page, and
// it fits every width in light and dark.

test.describe.configure({ timeout: 120_000 });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

const FIGURES = [
  "Students",
  "With Premium",
  "On a Trial",
  "Premium Requests waiting",
  "Published Tests",
  "Failed Markings",
  "Open tickets",
];

/** A confirmed Student reports a problem from Home, so at least one ticket is open. */
async function aStudentReports(page: Page, request: APIRequestContext): Promise<void> {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  await page.getByRole("button", { name: "Get help or report a problem" }).click();
  const dialog = page.getByRole("dialog", { name: "Report a problem" });
  await dialog.getByRole("radio", { name: "A test or a question" }).check();
  await dialog
    .getByLabel("Tell us what happened")
    .fill(`The timer ${String(randomInt(1e6))} jumped forward.`);
  await dialog.getByRole("button", { name: "Send" }).click();
  await expect(dialog.getByRole("status")).toContainText(/Ticket ST-\d+ is open\./);
}

async function adminPage(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({ ...withBase(baseURL), storageState: ADMIN_SESSION });
  const page = await context.newPage();
  await asVisitor(page);
  return page;
}

/** No sideways scroll and 44 px targets, in light and dark, at every width (desktop only). */
async function fits(admin: Page, project: string): Promise<void> {
  if (project !== "desktop") return;
  for (const look of LOOKS) {
    await admin.setViewportSize({ width: look.width, height: 900 });
    await expect
      .poll(
        () =>
          admin.evaluate((theme) => {
            document.documentElement.dataset["theme"] = theme;
            return {
              sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
              small: [...document.querySelectorAll("main a, main button")]
                .filter((one) => {
                  const box = one.getBoundingClientRect();
                  return box.width > 0 && box.height < 43.5;
                })
                .map((one) => one.outerHTML.slice(0, 120)),
            };
          }, look.theme),
        { message: `${look.theme} at ${String(look.width)} px` },
      )
      .toEqual({ sideways: false, small: [] });
  }
  await admin.setViewportSize({ width: 1440, height: 900 });
}

/** The seven figures in order, each with its number, open tickets marked as needing an Admin. */
async function seesTheFigures(admin: Page): Promise<void> {
  const main = admin.getByRole("main");
  await expect(main.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
  const figures = main.getByRole("region", { name: "Figures" }).getByRole("link");
  await expect(figures).toHaveCount(FIGURES.length);
  const labels = await figures.evaluateAll((links) =>
    links.map((link) => (link.getAttribute("aria-label") ?? "").replace(/: [\d,]+.*$/, "")),
  );
  expect(labels).toEqual(FIGURES);
  await expect(figures.nth(6)).toHaveAccessibleName(/^Open tickets: \d+, needs you\. Open$/);
  await expect(main.locator("canvas, svg[role='img']")).toHaveCount(0);
  await expect(main.getByRole("heading", { level: 2 })).toHaveText(["Figures", "Needs you today"]);
}

test("an Admin lands on the Overview: the figures first, then what needs them today", async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  await aStudentReports(page, request);
  const admin = await adminPage(browser, baseURL);
  await admin.goto("/admin");
  await seesTheFigures(admin);
  await fits(admin, test.info().project.name);
  await admin.getByRole("link", { name: /^On a Trial: / }).click();
  await expect(admin).toHaveURL(/\/admin\/students\?tier=trial$/);
  await admin.goto("/admin");
  await admin.getByRole("link", { name: /^With Premium: / }).click();
  await expect(admin).toHaveURL(/\/admin\/students\?tier=premium$/);
  await expect(admin.getByLabel("Tier")).toHaveValue("premium");
  await admin.goto("/admin");
  const today = admin.getByRole("region", { name: "Needs you today" });
  await today.getByRole("link", { name: /^Answer: \d+ open support tickets?$/ }).click();
  await expect(admin).toHaveURL(/\/admin\/support\?open=ST-\d+$/);
  await expect(admin.getByRole("article")).toBeVisible();
  await admin.context().close();
});
