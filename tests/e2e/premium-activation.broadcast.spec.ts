import { randomInt } from "node:crypto";

import {
  expect as baseExpect,
  type APIRequestContext,
  type Browser,
  type Page,
} from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { codeFor, expect, newEmail, signUp, subjectsTo, test } from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./support/admin";
import {
  retireOldTestAdmins,
  setPricesAndHowToPay,
  studentIdOf,
  waitingRequestOf,
} from "./support/premium";

// Ticket 38 (stories 51, 158, 159 and 203 to 207; prototype: Admin, Premium Requests): an Admin
// sees the waiting requests with their count in the menu, opens one with its proof, approves it,
// and the Student is on Plus at once: told by email and by a banner shown once, and able to start
// a Module Mock. The Student then sends an upgrade, the Admin approves it, and the Student is on
// Max to the same end. A rejected request carries its reason to the Student, who may send a new
// one. The proof opens for the Admin. On a Student's page an Admin turns Premium on, changes its
// end and ends it early, each with a reason (stories 185 and 186). Every width fits in light and
// dark. Publishing a Module Mock tells every Student, so this runs with the broadcast journeys.

test.describe.configure({ timeout: 240_000 });

const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);
const PROOF = { name: "payment.pdf", mimeType: "application/pdf", buffer: PDF };

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

test.beforeAll(async () => {
  await setPricesAndHowToPay();
  await retireOldTestAdmins();
});

async function confirmedStudent(page: Page, request: APIRequestContext): Promise<string> {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  return email;
}

/** No sideways scroll and 44 px targets, in light and dark, at every width. */
async function fits(page: Page): Promise<void> {
  const size = page.viewportSize();
  for (const look of LOOKS) {
    await page.setViewportSize({ width: look.width, height: 900 });
    await expect
      .poll(
        () =>
          page.evaluate((theme) => {
            document.documentElement.dataset["theme"] = theme;
            const boxes = [...document.querySelectorAll("main a, main button, main select")].map(
              (one) => one.getBoundingClientRect(),
            );
            return {
              sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
              small: boxes.filter((box) => box.width > 0 && box.height < 43.5).length,
            };
          }, look.theme),
        { message: `${look.theme} at ${String(look.width)} px` },
      )
      .toEqual({ sideways: false, small: 0 });
  }
  if (size !== null) await page.setViewportSize(size);
}

function zipOf(title: string): Buffer {
  const choice = (number: number) => ({
    number,
    prompt: `What does paragraph ${String(number)} say?`,
    options: [
      { id: "A", text: "Markets close early" },
      { id: "B", text: "Markets open after dark" },
      { id: "C", text: "Markets sell only clothes" },
    ],
    answers: ["B"],
  });
  const passage = (from: number, count: number) => ({
    title: "After dark",
    paragraphs: [
      { letter: "A", text: "Night markets open after dark in many towns." },
      { letter: "B", text: "Most stalls sell food, and some sell clothes." },
    ],
    groups: [
      {
        type: "multiple_choice",
        instruction: "Choose the correct letter, A, B or C.",
        questions: Array.from({ length: count }, (_, at) => choice(from + at)),
      },
    ],
  });
  const test = {
    format: 2,
    module: "reading",
    kind: "module",
    title,
    minutes: 60,
    reading: { passages: [passage(1, 13), passage(14, 13), passage(27, 14)] },
  };
  const bytes = new TextEncoder().encode(JSON.stringify(test));
  return Buffer.from(zipFiles([{ name: "premium-activation/test.json", bytes }]));
}

/** An Admin's page, in its own browser. */
async function adminPage(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  return context.newPage();
}

/** An Admin imports and publishes a Reading Module Mock; answers its id. */
async function publishedMock(admin: Page): Promise<string> {
  const title = `River towns ${String(randomInt(1e9))}`;
  await importAndOpenTest(admin, "module.zip", zipOf(title));
  const id = /\/admin\/tests\/([0-9a-f-]{36})/.exec(admin.url())?.[1] ?? "";
  await admin.getByRole("main").getByRole("button", { name: "Publish", exact: true }).click();
  await admin
    .getByRole("dialog", { name: /^Publish “/ })
    .getByRole("button", { name: "Publish" })
    .click();
  await expect(admin.getByText("Students can take this Test.")).toBeVisible();
  return id;
}

async function sendWithProof(page: Page, address: string, button: string): Promise<void> {
  await page.goto(address);
  // The form is sent by the page's own code, so wait until it has loaded before choosing a file.
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Proof of payment").setInputFiles(PROOF);
  await page.getByRole("button", { name: button }).click();
  await expect(page.getByRole("heading", { name: /waiting for approval/i })).toBeVisible({
    timeout: 15_000,
  });
}

/** The Admin opens the Student's waiting request from the list. */
async function openRequest(admin: Page, email: string): Promise<void> {
  const id = await waitingRequestOf(email);
  await admin.goto("/admin/requests");
  if ((admin.viewportSize()?.width ?? 1440) >= 1024)
    await expect(
      admin
        .getByRole("navigation", { name: "Admin menu" })
        .getByRole("link", { name: /Requests, \d+ waiting$/ }),
    ).toBeVisible();
  // Nothing opens until a request is chosen.
  await expect(admin.getByRole("dialog")).toHaveCount(0);
  await expect(admin.getByRole("heading", { name: "Premium Requests", level: 1 })).toBeVisible();
  const card = admin.locator(`a[href="/admin/requests?open=${id}"]`);
  // Past the six oldest, the waiting requests are in a pop-up behind "See N more"; a request
  // always opens in its own pop-up, with Approve and Reject (owner, 6 December 2026). Wait for
  // one of the two before choosing: asked too early, neither shows yet, and a click on a
  // "See N more" that never comes waits until the test's time is up.
  const more = admin.getByRole("button", { name: /^See \d+ more$/ });
  await expect(card.or(more).first()).toBeVisible({ timeout: 15_000 });
  if (!(await card.isVisible())) await more.click({ timeout: 15_000 });
  await card.click({ timeout: 15_000 });
  await admin.waitForURL((url) => url.searchParams.get("open") === id);
  const popup = admin.getByRole("dialog", { name: "Premium Request" });
  await expect(popup.getByText("Proof of payment", { exact: true })).toBeVisible();
}

async function studentTold(request: APIRequestContext, email: string, subject: string) {
  await expect
    .poll(async () => (await subjectsTo(request, email)).includes(subject), { timeout: 30_000 })
    .toBe(true);
}

/** On the next page the Student loads the banner shows once; on the one after it is gone. */
async function bannerOnce(page: Page, title: string): Promise<void> {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: title })).toBeVisible();
  await page.goto("/tiers");
  await expect(page.getByText(title)).toHaveCount(0);
}

test("an Admin approves a request, the Student starts a Module Mock, then is upgraded to Max", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const email = await confirmedStudent(page, request);
  const admin = await adminPage(browser, baseURL);
  const mockId = await publishedMock(admin);

  await sendWithProof(page, "/tiers/request?tier=1", "Send the request");
  await page.goto("/");
  await expect(page.getByText("Your Premium Request was approved.")).toHaveCount(0);

  await openRequest(admin, email);
  await fits(admin);
  const proof = admin.getByRole("link", { name: "Open the PDF" });
  const address = (await proof.getAttribute("href")) ?? "";
  baseExpect((await admin.request.get(address, { maxRedirects: 0 })).status()).toBe(303);
  await admin.getByRole("button", { name: /^Approve: Plus until / }).click();
  await expect(admin.getByText(/^Approved\. Sita Gurung has Plus until /)).toBeVisible();
  await expect(admin).toHaveURL(/\/admin\/requests$/);
  await expect(admin.getByRole("region", { name: "Decided" })).toContainText("Approved");

  await studentTold(request, email, "Your Premium Request was approved");
  await bannerOnce(page, "Your Premium Request was approved.");
  await expect(
    page.getByRole("main").getByRole("region", { name: "Plus, your Tier" }),
  ).toBeVisible();
  await page.goto(`/tests/${mockId}`);
  await page.getByRole("button", { name: "Start the 60-minute timer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);

  await sendWithProof(page, "/tiers/request?tier=2", "Send the upgrade request");
  await openRequest(admin, email);
  await admin.getByRole("button", { name: /^Approve the upgrade: Max until / }).click();
  await expect(admin.getByText(/^Upgrade approved\. Sita Gurung has Max until /)).toBeVisible();
  await bannerOnce(page, "Your upgrade was approved.");
  await expect(
    page.getByRole("main").getByRole("region", { name: "Max, your Tier" }),
  ).toBeVisible();
  await admin.context().close();
});

test("a rejected request tells the Student why, and they may send a new one", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const email = await confirmedStudent(page, request);
  await sendWithProof(page, "/tiers/request?tier=2", "Send the request");

  const admin = await adminPage(browser, baseURL);
  await openRequest(admin, email);
  await admin.getByRole("button", { name: "Reject", exact: true }).click();
  const dialog = admin.getByRole("dialog", { name: "Reject Sita Gurung's request" });
  await dialog.getByRole("button", { name: "Reject the request" }).click();
  await expect(dialog.getByText("Write a reason. The Student reads it.")).toBeVisible();
  await dialog.getByLabel("Reason").fill("The payment did not reach our account.");
  await dialog.getByRole("button", { name: "Reject the request" }).click();
  await expect(admin.getByText("Rejected. Sita Gurung is told why by email.")).toBeVisible();
  await expect(admin.getByRole("region", { name: "Decided" })).toContainText(
    "The payment did not reach our account.",
  );
  await admin.context().close();

  await studentTold(request, email, "Your Premium Request was not approved");
  await page.goto("/");
  const banner = page
    .getByRole("status")
    .filter({ hasText: "Your request for Max was not approved." });
  await expect(banner).toBeVisible();
  await banner.getByRole("link", { name: "See why" }).click();
  const main = page.getByRole("main");
  await expect(main).toContainText("The payment did not reach our account.");
  await expect(main.getByRole("heading", { name: "Send your proof of payment" })).toBeVisible();
});

/** On the Student's page: move the end of the running Premium Period, then end it today. */
async function changeEndThenEndEarly(admin: Page): Promise<void> {
  const card = admin.getByRole("region", { name: "Tier and Premium Period" });
  await card.getByRole("button", { name: "Change the end date" }).click();
  const end = admin.getByRole("dialog", { name: "Change the end date" });
  await end.getByLabel("New end date").fill("2099-03-15");
  await end.getByLabel("Reason").fill("Two weeks given back for a holiday.");
  await end.getByRole("button", { name: "Change the end date" }).click();
  await expect(admin.getByText("The Premium Period now ends on 15 Mar 2099.")).toBeVisible();

  await card.getByRole("button", { name: "End early" }).click();
  const early = admin.getByRole("dialog", { name: "End Sita Gurung's Premium today?" });
  await early.getByLabel("Reason").fill("The payment was returned by the bank.");
  await early.getByRole("button", { name: "End Premium today" }).click();
  await expect(admin.getByText("Sita Gurung is on Basic now.")).toBeVisible();
}

test("an Admin turns Premium on for a Student, changes its end and ends it early", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const email = await confirmedStudent(page, request);
  const admin = await adminPage(browser, baseURL);
  await admin.goto(`/admin/students/${await studentIdOf(email)}`);
  const card = admin.getByRole("region", { name: "Tier and Premium Period" });
  await expect(card).toContainText("No Premium Period.");
  await fits(admin);

  await card.getByRole("button", { name: "Turn Premium on" }).click();
  const on = admin.getByRole("dialog", { name: "Turn Premium on for Sita Gurung" });
  await on.getByLabel("Tier").selectOption("2");
  await on.getByRole("button", { name: "Turn Premium on" }).click();
  await expect(on.getByText("Write a note. It is kept with the Premium Period.")).toBeVisible();
  await on.getByLabel("Note").fill("Paid in cash at the office.");
  await on.getByRole("button", { name: "Turn Premium on" }).click();
  await expect(admin.getByText(/^Sita Gurung has Max until /)).toBeVisible();
  await expect(card.getByRole("button", { name: "End early" })).toBeVisible();
  await fits(admin);
  await page.goto("/tiers");
  await expect(
    page.getByRole("main").getByRole("region", { name: "Max, your Tier" }),
  ).toBeVisible();

  await changeEndThenEndEarly(admin);
  await expect(card.getByRole("button", { name: "Turn Premium on" })).toBeVisible();
  await admin.context().close();
  await page.goto("/tiers");
  await expect(
    page.getByRole("main").getByRole("region", { name: "Basic, your Tier" }),
  ).toBeVisible();
});
