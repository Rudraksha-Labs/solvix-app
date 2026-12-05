import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { ADMIN_SESSION, withBase } from "./support/admin";
import { asVisitor, codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { openNotificationsPage } from "./support/notifications";

// Ticket 42 (stories 253 to 256 and 271; prototype: Admin, Support), against the running local
// stack at 1440 and 390 px (the two projects): a Student reports a problem with Help; an Admin
// sees Support's count in the menu, finds the ticket in the list, opens it (on a phone the list
// and the ticket are separate steps), marks it in progress, replies and resolves it with a note,
// each shown with the Admin's name on the admin side; the Student sees each in Notifications and
// on My tickets signed "Solvix Support", never the Admin's name. Text shaped like HTML stays
// text. The Support page fits every width in light and dark.

test.describe.configure({ timeout: 180_000 });

const ADMIN_NAME = "Local Admin";
const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

async function confirmedStudent(page: Page, request: APIRequestContext): Promise<void> {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
}

/** Report a problem from Home with Help; the ticket's number. */
async function report(page: Page, text: string): Promise<string> {
  await page.getByRole("button", { name: "Get help or report a problem" }).click();
  const dialog = page.getByRole("dialog", { name: "Report a problem" });
  await dialog.getByRole("radio", { name: "A test or a question" }).check();
  await dialog.getByLabel("Tell us what happened").fill(text);
  await dialog.getByRole("button", { name: "Send" }).click();
  const sent = dialog.getByRole("status");
  await expect(sent).toContainText(/Sent\. Ticket ST-\d+ is open\./);
  const number = /ST-\d+/.exec((await sent.textContent()) ?? "")?.[0] ?? "";
  await dialog.getByRole("button", { name: "Close" }).first().click();
  return number;
}

async function adminPage(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({ ...withBase(baseURL), storageState: ADMIN_SESSION });
  const page = await context.newPage();
  await asVisitor(page);
  return page;
}

/** The menu shows Support's count: beside Support on a computer, on More on a phone. */
async function seesTheCount(admin: Page, phone: boolean): Promise<void> {
  const menu = admin.getByRole("navigation", { name: "Admin menu" });
  const counted = phone
    ? menu.getByRole("button", { name: /^More, \d+ waiting$/ })
    : menu.getByRole("link", { name: /^Support, \d+ waiting$/ });
  await expect(counted).toBeVisible();
}

/** Find the ticket in the list and open it; on a phone the list gives way to the ticket. */
async function opensTheTicket(admin: Page, number: string, phone: boolean): Promise<void> {
  await admin.goto("/admin/support?status=open");
  await expect(admin.getByRole("heading", { name: "Support", level: 1 })).toBeVisible();
  const row = admin.getByRole("list", { name: "Tickets" }).getByRole("link", { name: number });
  await expect(row).toContainText("Sita Gurung");
  await expect(row).toContainText("Open");
  await row.click();
  await expect.poll(() => new URL(admin.url()).searchParams.get("open")).toBe(number);
  const ticket = admin.getByRole("article");
  await expect(ticket.getByRole("heading", { level: 2 })).toContainText(number);
  if (phone) {
    await expect(admin.getByRole("list", { name: "Tickets" })).toBeHidden();
    await expect(ticket.getByRole("link", { name: "All tickets" })).toBeVisible();
  }
}

async function toastSays(admin: Page, words: string): Promise<void> {
  await expect(admin.getByRole("status").filter({ hasText: words })).toBeVisible();
}

/** Mark in progress, reply and resolve with a note; each named with the Admin on this side. */
async function answers(admin: Page, number: string, shaped: string): Promise<void> {
  const ticket = admin.getByRole("article");
  const conversation = ticket.getByRole("list", { name: "Conversation" });
  await expect(conversation).toContainText(shaped);
  await expect(conversation.locator("img")).toHaveCount(0);
  await ticket.getByRole("button", { name: "Mark in progress" }).click();
  await toastSays(admin, `${number} is in progress. Sita Gurung is told.`);
  await expect(conversation).toContainText(`Marked in progress · ${ADMIN_NAME}`);
  await ticket.getByLabel("Reply to Sita Gurung").fill("We are checking the recording now.");
  await ticket.getByRole("button", { name: "Send reply" }).click();
  await toastSays(admin, "Reply sent. Sita Gurung sees it in My tickets and Notifications.");
  await expect(conversation).toContainText(`${ADMIN_NAME} (Admin)`);
  await ticket.getByRole("button", { name: "Resolve" }).click();
  const dialog = admin.getByRole("dialog", { name: `Resolve ${number}` });
  await dialog.getByLabel("What was done").fill("Uploaded the full recording again.");
  await dialog.getByRole("button", { name: "Resolve" }).click();
  await toastSays(admin, `${number} resolved. Sita Gurung is told.`);
  await expect(ticket.getByRole("note")).toContainText(`Resolved by ${ADMIN_NAME}`);
  await expect(ticket.getByRole("button", { name: "Reopen" })).toBeVisible();
}

/** The Student sees each, signed Solvix Support, and never the Admin's name. */
async function studentSeesEach(page: Page, number: string): Promise<void> {
  await page.goto("/");
  await openNotificationsPage(page);
  const main = page.getByRole("main");
  for (const title of [
    `Solvix Support is looking at ${number}`,
    `Solvix Support replied to ${number}`,
    `Solvix Support resolved ${number}`,
  ])
    await expect(main.getByText(title)).toBeVisible();
  await expect(main).not.toContainText(ADMIN_NAME);
  await page.goto(`/tickets/${number}`);
  await expect(main).toContainText("Resolved");
  await expect(main).toContainText("We are checking the recording now.");
  await expect(main).toContainText("Uploaded the full recording again.");
  await expect(main).toContainText("Solvix Support");
  await expect(main).not.toContainText(ADMIN_NAME);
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
              small: [...document.querySelectorAll("main a, main button, main select")]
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

test("an Admin marks a ticket in progress, replies and resolves it; the Student sees Solvix Support", async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  const phone = test.info().project.name === "phone";
  const shaped = `<img src=x onerror=alert(1)> The recording ${String(randomInt(1e6))} stops early.`;
  await confirmedStudent(page, request);
  const number = await report(page, shaped);
  const admin = await adminPage(browser, baseURL);
  await admin.goto("/admin/support");
  await seesTheCount(admin, phone);
  await fits(admin, test.info().project.name);
  await opensTheTicket(admin, number, phone);
  await answers(admin, number, shaped);
  await fits(admin, test.info().project.name);
  await studentSeesEach(page, number);
  await admin.context().close();
});
