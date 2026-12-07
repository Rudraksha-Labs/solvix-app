import { randomUUID } from "node:crypto";

import type { APIRequestContext, BrowserContext, Page } from "@playwright/test";

import { ADMIN_ROUTES } from "@/app/(admin)/admin/_components/menu";

import { ADMIN_SESSION, FIRST_ADMIN, withBase } from "./support/admin";
import {
  asVisitor,
  codeFor,
  expect,
  LIGHT_PAPER,
  logIn,
  newEmail,
  sentTo,
  signUp,
  test,
} from "./support/accounts";

// Ticket 08: the first Admin (made by the migrate step from sample.env), the admin frame, the
// one guard on every admin address, and inviting, joining and deactivating an Admin, at 1440
// and 390 px, against the running local stack.

const ADMIN_PASSWORD = "joined-admin-pass-1";

/** The admin journeys below start with the first Admin's session made by admin.setup.ts. */
const asFirstAdmin = { storageState: ADMIN_SESSION };

/** A browser that has never logged in. */
const NO_SESSION = { cookies: [], origins: [] };

test.describe(() => {
  test.use(asFirstAdmin);

  test("the admin frame has its own light and dark switch, remembered on the next page", async ({
    page,
  }) => {
    await page.goto("/admin");
    // The reload loader leaves two seconds after the page starts working: then a press counts.
    const ready = page.getByTestId("splash");
    await expect(ready).toHaveCount(0);
    const html = page.locator("html");
    const toDark = page.getByRole("button", { name: "Switch to dark theme" });
    if ((await toDark.count()) === 0)
      await page.getByRole("button", { name: "Switch to light theme" }).click();
    await page.getByRole("button", { name: "Switch to dark theme" }).click();
    await expect(html).toHaveAttribute("data-theme", "dark");
    // The choice is sent to be remembered after it shows: reload once it has been sent.
    await page.waitForLoadState("networkidle");
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await expect(ready).toHaveCount(0);
    await page.getByRole("button", { name: "Switch to light theme" }).click();
    await expect(html).toHaveAttribute("data-theme", "light");
  });
});

/** Every admin address, a record's [id] filled with an id that could be anyone's. */
const ADDRESSES = ADMIN_ROUTES.map((route) => route.replace(/\[[A-Za-z]+\]/g, () => randomUUID()));

test("every admin address sends a visitor to log in and a Student home, as any unknown address", async ({
  page,
  request,
}) => {
  // Every admin address twice, each sent on by a redirect: more than the default 30 s.
  test.setTimeout(90_000);
  for (const route of ADDRESSES) {
    await page.goto(route);
    await sentTo(page, "/login");
    await expect(page.getByRole("navigation", { name: "Admin menu" })).toHaveCount(0);
  }
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  for (const route of ADDRESSES) {
    await page.goto(route);
    await sentTo(page, "/");
    await expect(page.getByText("Admins")).toHaveCount(0);
  }
});

/** Invite this email from the Admins page, and see it listed as Invited. */
async function invite(page: Page, email: string): Promise<void> {
  await page.goto("/admin/admins");
  await page.getByRole("button", { name: "Invite an Admin" }).click();
  const dialog = page.getByRole("dialog", { name: "Invite an Admin" });
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByRole("button", { name: "Send the invite" }).click();
  await expect(page.getByRole("status")).toContainText(`Invite sent to ${email}`);
  const row = page.getByRole("listitem").filter({ hasText: email });
  await expect(row.getByText("Invited, not joined yet")).toBeVisible();
}

/** A page in this context, coming from the test's own network address. */
async function visitorPage(context: BrowserContext, address: string): Promise<Page> {
  const page = await context.newPage();
  await asVisitor(page, address);
  return page;
}

/** Join on /join-admin with the emailed code, the person's own name and password. */
async function join(joiner: Page, request: APIRequestContext, email: string): Promise<void> {
  await joiner.goto("/join-admin");
  await joiner.getByLabel("Email").fill(email);
  await joiner
    .getByLabel("Code")
    .fill(await codeFor(request, email, "Your Solvix Admin invite code"));
  await joiner.getByLabel("Your name").fill("Bikash Admin");
  await joiner.getByLabel("Choose a password", { exact: true }).fill(ADMIN_PASSWORD);
  await joiner.getByRole("button", { name: "Join Solvix" }).click();
  await expect(joiner).toHaveURL(/\/admin$/);
}

test.describe(() => {
  test.use(asFirstAdmin);

  test("an Admin invites another, who joins with the code and their own password, and is then deactivated", async ({
    page,
    request,
    browser,
    baseURL,
    visitor,
  }) => {
    const email = newEmail();
    await invite(page, email);
    // A new context takes this file's options, so it is given an empty session of its own.
    const theirs = await browser.newContext({ ...withBase(baseURL), storageState: NO_SESSION });
    const joiner = await theirs.newPage();
    await asVisitor(joiner, visitor);
    await join(joiner, request, email);

    await page.reload();
    const joined = page.getByRole("listitem").filter({ hasText: email });
    await expect(joined.getByText("Active")).toBeVisible();
    await joined.getByRole("button", { name: "Deactivate" }).click();
    await page
      .getByRole("dialog", { name: "Deactivate Bikash Admin?" })
      .getByRole("button", { name: "Deactivate" })
      .click();
    await expect(page.getByRole("status")).toContainText("Bikash Admin is deactivated.");
    await expect(joined.getByText("Deactivated")).toBeVisible();
    await joiner.goto("/admin");
    await expect(joiner).not.toHaveURL(/\/admin/);
    await expect(joiner.getByRole("navigation", { name: "Admin menu" })).toHaveCount(0);
    await theirs.close();
  });
});

test.describe(() => {
  test.use(asFirstAdmin);

  test("an Admin cannot deactivate themselves, and the page says why", async ({ page }) => {
    await page.goto("/admin/admins");
    const mine = page.getByRole("listitem").filter({ hasText: FIRST_ADMIN.email });
    await expect(mine.getByRole("button", { name: "Deactivate" })).toBeDisabled();
    await expect(
      mine.getByText("You cannot deactivate yourself. Ask another Admin."),
    ).toBeVisible();
  });
});

test.describe(() => {
  test.use(asFirstAdmin);

  test("the admin pages have no sideways scroll from 360 to 1440 px", async ({ page }) => {
    await page.goto("/admin");
    for (const width of [1440, 1024, 820, 390, 360]) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of ["/admin", "/admin/admins"]) {
        await page.goto(route);
        const sideways = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        );
        expect(sideways, `${route} at ${String(width)} px`).toBe(false);
      }
    }
  });
});

test.describe(() => {
  test.use(asFirstAdmin);

  test("an Admin logs in on the same always-light page and lands on the admin Overview", async ({
    page,
    request,
    browser,
    baseURL,
    visitor,
  }) => {
    const email = newEmail();
    await invite(page, email);
    const theirs = await browser.newContext({ ...withBase(baseURL), storageState: NO_SESSION });
    await join(await visitorPage(theirs, visitor), request, email);
    await theirs.close();

    const fresh = await browser.newContext({ ...withBase(baseURL), storageState: NO_SESSION });
    const admin = await visitorPage(fresh, visitor);
    await admin.goto("/login");
    await expect(admin.locator("body")).toHaveCSS("background-color", LIGHT_PAPER);
    await expect(admin.getByRole("button", { name: /Switch to (dark|light) theme/ })).toHaveCount(
      0,
    );
    await logIn(admin, email, ADMIN_PASSWORD);
    await expect(admin).toHaveURL(/\/admin$/);
    await expect(admin.getByRole("heading", { name: "Overview" })).toBeVisible();
    await expect(admin.getByRole("link", { name: "Solvix Admin: Overview" })).toBeVisible();
    await expect(admin.getByRole("navigation", { name: "Admin menu" })).toBeVisible();
    await expect(admin.getByLabel("Bikash Admin: account menu")).toBeVisible();
    await admin.goto("/");
    await expect(admin).toHaveURL(/\/admin$/);
    await fresh.close();
  });
});
