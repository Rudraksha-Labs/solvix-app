import { randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { ADMIN_SESSION, withBase } from "./support/admin";
import {
  asVisitor,
  codeFor,
  expect,
  logIn,
  newEmail,
  PARTNER_CODE_ASK,
  signUp,
  test,
} from "./support/accounts";

// Ticket 40 (stories 182 to 184 and 187 to 192; prototypes: Admin, Students and One Student),
// against the running local stack at 1440 and 390 px (the two projects). An Admin finds a linked
// Student on Trial by search and filters, downloads the CSV, opens their page, ends the Trial
// early, gives extra mocks, deactivates the account (the Student is logged out and cannot log in)
// and reactivates it; the history says each. Both pages fit every width in light and dark.
// Opening an Attempt's Result needs a published Test, so it is in admin-students.broadcast.

test.use({ partnerCodeAsk: "keep" });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

async function adminPage(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({ ...withBase(baseURL), storageState: ADMIN_SESSION });
  const page = await context.newPage();
  await asVisitor(page);
  return page;
}

/** A Consultancy with a fresh code; its name and code. */
async function addConsultancy(admin: Page) {
  const code = `STU${String(randomInt(1e8)).padStart(8, "0")}`;
  const name = `Riverside ${code}`;
  await admin.goto("/admin/consultancies");
  await admin.getByRole("button", { name: "Add a Consultancy" }).click();
  const dialog = admin.getByRole("dialog", { name: "Add a Consultancy" });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Contact person").fill("Ram Thapa");
  await dialog.getByLabel("Partner Code").fill(code);
  await dialog.getByRole("button", { name: "Add the Consultancy" }).click();
  await expect(admin.getByRole("status")).toContainText(`${name} added.`);
  return { name, code };
}

/** A new confirmed Student who entered this code; their email. */
async function newStudentAsks(page: Page, request: APIRequestContext, code: string) {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  const ask = page.getByRole("dialog", { name: PARTNER_CODE_ASK });
  await ask.getByLabel("Partner Code").fill(code);
  await ask.getByRole("button", { name: "Add the code" }).click();
  await ask.getByRole("button", { name: "Done" }).click();
  return email;
}

/** Approve the link on Consultancy links: the Trial starts. */
async function approve(admin: Page, consultancy: string): Promise<void> {
  await admin.goto("/admin/links");
  const row = admin.getByRole("row").filter({ hasText: consultancy });
  await row.getByRole("button", { name: "Approve Sita Gurung's link" }).click();
  await admin
    .getByRole("dialog", { name: "Approve Sita Gurung's Consultancy link?" })
    .getByRole("button", { name: "Approve and start the Trial" })
    .click();
  await expect(row).toContainText("Approved");
}

/** A linked Student on Trial, made through the screens; their email and Consultancy. */
async function linkedOnTrial(page: Page, admin: Page, request: APIRequestContext) {
  const { name, code } = await addConsultancy(admin);
  const email = await newStudentAsks(page, request, code);
  await approve(admin, name);
  return { email, consultancy: name };
}

function studentRow(admin: Page, email: string) {
  return admin.getByRole("main").getByRole("row").filter({ hasText: email });
}

async function findsAndDownloads(admin: Page, email: string, consultancy: string) {
  await admin.goto("/admin/students");
  await expect(admin.getByRole("heading", { level: 1, name: "Students" })).toBeVisible();
  await admin.getByLabel("Search by name or email").fill(email);
  await expect(admin).toHaveURL(/\?q=/);
  await expect(admin.getByText("Showing 1–1 of 1 Student")).toBeVisible();
  const row = studentRow(admin, email);
  // On a Trial the list shows the Trial badge alone, no days left (decision 151).
  await expect(row.getByText("Trial", { exact: true })).toBeVisible();
  await expect(row).not.toContainText(/days? left/);
  await expect(row).toContainText(consultancy);
  await admin.getByLabel("Tier", { exact: true }).selectOption("trial");
  await expect(admin).toHaveURL(/tier=trial/);
  await admin.getByLabel("Consultancy", { exact: true }).selectOption({ label: consultancy });
  await expect(admin).toHaveURL(/consultancy=[0-9a-f-]{36}/);
  await expect(row).toBeVisible();
  const download = admin.waitForEvent("download");
  await admin.getByRole("button", { name: "Download CSV" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("solvix-students.csv");
  const csv = await readFile(await file.path(), "utf8");
  expect(csv.split("\n")[0]).toContain('"Name","Email","Tier","Trial"');
  expect(csv).toContain(email);
  await expect(admin.getByRole("status")).toContainText(
    "solvix-students.csv downloaded: 1 Student.",
  );
  await row.getByRole("link", { name: "Sita Gurung" }).click();
  await expect(admin).toHaveURL(/\/admin\/students\/[0-9a-f-]{36}$/);
}

async function endsTrialAndGivesMocks(admin: Page): Promise<void> {
  const card = admin.getByRole("region", { name: "Consultancy Link and Trial" });
  await expect(card).toContainText("Linked");
  await card.getByRole("button", { name: "End the Trial early" }).click();
  const end = admin.getByRole("dialog", { name: "End Sita Gurung's Trial today?" });
  await end.getByLabel("Reason").fill("Linked to the wrong Consultancy");
  await end.getByRole("button", { name: "End the Trial today" }).click();
  await expect(admin.getByRole("status")).toContainText(/^Sita Gurung's Trial has ended/);
  await expect(card).toContainText("A Student gets the Trial once.");

  await admin.getByRole("button", { name: "Give extra mocks" }).click();
  const give = admin.getByRole("dialog", { name: "Give Sita Gurung extra mocks" });
  await give.getByLabel("How many").fill("2");
  await give.getByLabel("Reason").fill("A recording failed");
  await give.getByRole("button", { name: "Give extra mocks" }).click();
  await expect(admin.getByRole("status")).toContainText(/^2 extra .+ given to Sita Gurung\.$/);
  await expect(admin.getByRole("region", { name: "Monthly Allowance" })).toContainText(
    "Includes 2 extra.",
  );
}

async function deactivates(admin: Page, page: Page, email: string): Promise<void> {
  await admin.getByRole("button", { name: "Deactivate account" }).click();
  const dialog = admin.getByRole("dialog", { name: "Deactivate Sita Gurung's account?" });
  await dialog.getByLabel("Reason").fill("Shared the account with a friend");
  await dialog.getByRole("button", { name: "Deactivate account" }).click();
  await expect(admin.getByText("Sita Gurung's account is deactivated.")).toBeVisible();
  await expect(admin.getByText("This account is deactivated.")).toBeVisible();

  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await logIn(page, email);
  await expect(page.getByText("That email and password do not match.")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
}

async function reactivates(admin: Page, page: Page, email: string): Promise<void> {
  await admin.getByRole("button", { name: "Reactivate account" }).click();
  await expect(admin.getByText("Sita Gurung can log in again.")).toBeVisible();
  await page.goto("/login");
  await logIn(page, email);
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  const history = admin.getByRole("region", { name: "History of actions" });
  await admin.reload();
  for (const what of [
    /reactivated the account\./,
    /deactivated the account\./,
    /ended the .+ Trial early/,
    /signed up\./,
  ])
    await expect(history.getByText(what).first()).toBeVisible();
  await expect(history).toContainText("Reason: Shared the account with a friend");
}

test("an Admin finds a Student, ends their Trial, gives extra mocks, deactivates and reactivates them", async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  test.slow(true, "two people and every change on a Student's page");
  const admin = await adminPage(browser, baseURL);
  const { email, consultancy } = await linkedOnTrial(page, admin, request);
  await findsAndDownloads(admin, email, consultancy);
  await endsTrialAndGivesMocks(admin);
  await deactivates(admin, page, email);
  await reactivates(admin, page, email);
  await admin.context().close();
});

test("the Students list and a Student's page fit every width in light and dark", async ({
  page,
  browser,
  baseURL,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "sets every width itself");
  test.slow(true, "two pages, each at five widths in two themes");
  const admin = await adminPage(browser, baseURL);
  const { email } = await linkedOnTrial(page, admin, request);
  await admin.goto("/admin/students");
  await fits(admin);
  await admin.setViewportSize({ width: 1440, height: 900 });
  await admin.getByLabel("Search by name or email").fill(email);
  await studentRow(admin, email).getByRole("link", { name: "Sita Gurung" }).click();
  await expect(admin.getByRole("region", { name: "Consultancy Link and Trial" })).toBeVisible();
  await fits(admin);
  await admin.context().close();
});

/** No sideways scroll and 44 px targets, in light and dark, at every width. */
async function fits(page: Page): Promise<void> {
  for (const look of LOOKS) {
    await page.setViewportSize({ width: look.width, height: 900 });
    await expect
      .poll(
        () =>
          page.evaluate((theme) => {
            document.documentElement.dataset["theme"] = theme;
            const boxes = [
              ...document.querySelectorAll("main a, main button, main select, main input"),
            ].map((one) => one.getBoundingClientRect());
            return {
              sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
              small: boxes.filter((box) => box.width > 0 && box.height < 43.5).length,
            };
          }, look.theme),
        { message: `${look.theme} at ${String(look.width)} px` },
      )
      .toEqual({ sideways: false, small: 0 });
  }
}
