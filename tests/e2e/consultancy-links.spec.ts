import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { ADMIN_SESSION, withBase } from "./support/admin";
import {
  asVisitor,
  codeFor,
  expect,
  newEmail,
  PARTNER_CODE_ASK,
  signUp,
  test,
} from "./support/accounts";
import { openNotificationsPage } from "./support/notifications";
import { moveTrialPastItsEnd, runTrialsEnded } from "./support/premium";

// Ticket 15: Consultancy Link approval and the Trial (stories 19, 20, 25 to 31, 58 and 199 to
// 202), at 1440 and 390 px (the two projects), against the running local stack. A new Student
// enters a code in the pop-up; an Admin approves on Consultancy links; the Student sees the Trial
// with Module Mocks open; the clock moves past it, Module Mocks lock and the Student is told once.
// Starting a Module Mock itself comes with Attempts (ticket 19): here Module Mocks are shown open
// by the Monthly Allowance, which is what decides whether one may start.

test.use({ partnerCodeAsk: "keep" });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

function newCode(): string {
  return `LNK${String(randomInt(1e8)).padStart(8, "0")}`;
}

async function adminPage(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({ ...withBase(baseURL), storageState: ADMIN_SESSION });
  const page = await context.newPage();
  await asVisitor(page);
  return page;
}

/** Add a Consultancy with this code; its name. */
async function addConsultancy(admin: Page, code: string): Promise<string> {
  const name = `Lakeview ${code}`;
  await admin.goto("/admin/consultancies");
  await admin.getByRole("button", { name: "Add a Consultancy" }).click();
  const dialog = admin.getByRole("dialog", { name: "Add a Consultancy" });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Contact person").fill("Ram Thapa");
  await dialog.getByLabel("Partner Code").fill(code);
  await dialog.getByRole("button", { name: "Add the Consultancy" }).click();
  await expect(admin.getByRole("status")).toContainText(`${name} added.`);
  return name;
}

/** Sign up, confirm, and enter the code in the pop-up: the link now waits. */
async function newStudentAsks(page: Page, request: APIRequestContext, code: string) {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  const ask = page.getByRole("dialog", { name: PARTNER_CODE_ASK });
  await ask.getByLabel("Partner Code").fill(code);
  await ask.getByRole("button", { name: "Add the code" }).click();
  await expect(ask).toContainText("now waits for an Admin to approve it");
  await ask.getByRole("button", { name: "Done" }).click();
  return email;
}

/** The waiting link's row on Consultancy links, found by the Consultancy's own name. */
function waitingRow(admin: Page, name: string) {
  return admin.getByRole("row").filter({ hasText: name });
}

async function approve(admin: Page, name: string): Promise<void> {
  await admin.goto("/admin/links");
  await expect(admin.getByRole("heading", { level: 1, name: "Consultancy links" })).toBeVisible();
  const row = waitingRow(admin, name);
  await expect(row).toContainText("Sita Gurung");
  await row.getByRole("button", { name: "Approve Sita Gurung's link" }).click();
  const dialog = admin.getByRole("dialog", { name: "Approve Sita Gurung's Consultancy link?" });
  await expect(dialog).toContainText(/Links the Student and starts a \d+-day .+ Trial\./);
  await expect(dialog).toContainText("The Trial ends");
  await dialog.getByRole("button", { name: "Approve and start the Trial" }).click();
  await expect(admin.getByRole("status")).toContainText(
    /Approved\. Sita Gurung is linked to .+ and has .+ on Trial until/,
  );
  await expect(waitingRow(admin, name)).toContainText("Approved");
  await expect(waitingRow(admin, name)).toContainText(/Linked\. A \d+-day .+ Trial started\./);
}

function allowance(page: Page) {
  return page.getByRole("region", { name: "Monthly Allowance" });
}

async function expectOnTrial(page: Page, name: string): Promise<void> {
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: /^Your Tier: .+, on a Trial\. See Tiers$/ }),
  ).toBeVisible();
  const card = page.getByRole("region", { name: /^\d+ days? of .+ left$/ });
  await expect(card).toContainText(`Your Trial, from ${name}`);
  await expect(card.getByRole("img", { name: /^0 of \d+ days used$/ })).toBeVisible();
  await expect(
    allowance(page).getByRole("img", { name: /^Module Mocks: (\d+) of \1 left$/ }),
  ).toBeVisible();
  await expect(page.getByText(/is waiting for an Admin to approve it/)).toHaveCount(0);
  await page.goto("/settings/consultancy");
  const section = page.getByRole("region", { name: "Consultancy" });
  await expect(section.getByText("Linked", { exact: true })).toBeVisible();
  await expect(section).toContainText(/\d+ days? of your Trial left/);
  await expect(section).toContainText("This link cannot be changed once it is made.");
}

async function expectTrialOver(page: Page): Promise<void> {
  // The page records the line seen in the background (a server action); wait for that answer
  // before the reload, or a quick reload can stop it and the line shows again.
  const seen = page.waitForResponse(
    (answer) => answer.request().method() === "POST" && "next-action" in answer.request().headers(),
  );
  await page.goto("/");
  await expect(page.getByRole("link", { name: /^Your Tier: [^,]+\. See Tiers$/ })).toBeVisible();
  await expect(
    allowance(page).getByRole("img", { name: /^Module Mocks: Comes with .+$/ }),
  ).toBeVisible();
  const line = page
    .getByRole("main")
    .getByRole("status")
    .filter({ hasText: /Trial has ended/ });
  await expect(line).toContainText("keep the Results you earned");
  await seen;
  await page.reload();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  await expect(page.getByRole("main").getByText(/Trial has ended/)).toHaveCount(0);
}

// These journeys go through the Admin pages and the Student pages several times; on a local
// database with many Students they can take longer than the default 30 s.
test.describe.configure({ timeout: 60_000 });

test("a new Student's link is approved, the Trial runs with Module Mocks open, then ends and they are told", async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  test.slow(true, "two people, a background job and every step of the Trial");
  const admin = await adminPage(browser, baseURL);
  const code = newCode();
  const name = await addConsultancy(admin, code);
  const email = await newStudentAsks(page, request, code);
  await page.reload();
  await expect(
    page.getByText(`Your link to ${name} is waiting for an Admin to approve it.`),
  ).toBeVisible();

  await approve(admin, name);
  await admin.context().close();
  await expectOnTrial(page, name);

  await moveTrialPastItsEnd(email);
  await runTrialsEnded();
  await expectTrialOver(page);
  await openNotificationsPage(page);
  const list = page.getByRole("main");
  await expect
    .poll(async () => {
      await page.reload();
      return list.getByText(/^Your .+ Trial has ended$/).count();
    })
    .toBe(1);
  await expect(list.getByText("Your Consultancy link was approved")).toBeVisible();
  await expect(list.getByText("Your Partner Code was sent for approval")).toBeVisible();
});

test("a rejected link shows the Admin's reason in Settings and the Student can enter a code again", async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  const admin = await adminPage(browser, baseURL);
  const code = newCode();
  const name = await addConsultancy(admin, code);
  await newStudentAsks(page, request, code);
  await admin.goto("/admin/links");
  await waitingRow(admin, name).getByRole("button", { name: "Reject Sita Gurung's link" }).click();
  const dialog = admin.getByRole("dialog", { name: "Reject Sita Gurung's Consultancy link?" });
  await dialog.getByRole("button", { name: "Reject the link" }).click();
  await expect(dialog.getByText("Write a reason. The Student reads it.")).toBeVisible();
  await dialog.getByLabel("Reason").fill("The Consultancy did not recognise you. Ask them first.");
  await dialog.getByRole("button", { name: "Reject the link" }).click();
  await expect(admin.getByRole("status")).toContainText("Rejected. Sita Gurung is told why");
  await expect(waitingRow(admin, name)).toContainText("Not linked. Reason given to the Student");
  await admin.context().close();

  await page.goto("/settings/consultancy");
  const section = page.getByRole("region", { name: "Consultancy" });
  await expect(section.getByText("Not approved", { exact: true })).toBeVisible();
  await expect(section).toContainText("The Consultancy did not recognise you. Ask them first.");
  await section.getByLabel("Partner Code").fill(code);
  await section.getByRole("button", { name: "Send this code" }).click();
  await expect(section.getByText("Waiting for approval")).toBeVisible();
});

test("the links page, Home on a Trial and Settings fit every width in light and dark", async ({
  page,
  browser,
  baseURL,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "sets every width itself");
  test.slow(true, "four pages, each at five widths in two themes");
  const admin = await adminPage(browser, baseURL);
  const code = newCode();
  const name = await addConsultancy(admin, code);
  await newStudentAsks(page, request, code);
  await admin.goto("/admin/links");
  await expect(waitingRow(admin, name)).toBeVisible();
  await fitsEverywhere(admin);
  await admin.setViewportSize({ width: 1440, height: 900 });
  await approve(admin, name);
  await fitsEverywhere(admin);
  await admin.context().close();
  await page.goto("/");
  await fitsEverywhere(page);
  await page.goto("/settings/consultancy");
  await fitsEverywhere(page);
});

async function fitsEverywhere(page: Page): Promise<void> {
  for (const look of LOOKS) {
    await page.setViewportSize({ width: look.width, height: 900 });
    await expect
      .poll(() => measure(page, look.theme), {
        message: `${look.theme} at ${String(look.width)} px`,
      })
      .toEqual({ sideways: false, small: 0 });
  }
}

function measure(page: Page, theme: string) {
  return page.evaluate((chosen) => {
    document.documentElement.dataset["theme"] = chosen;
    const root = document.querySelector("main");
    const targets = root === null ? [] : [...root.querySelectorAll("a, button, input, textarea")];
    return {
      sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      small: targets
        .filter((one) => !(one instanceof HTMLInputElement && one.type === "hidden"))
        .map((one) => one.getBoundingClientRect())
        .filter((box) => box.width > 0 && box.height < 43.5).length,
    };
  }, theme);
}
