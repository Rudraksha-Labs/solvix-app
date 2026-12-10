import { randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";

import type { Browser, Page } from "@playwright/test";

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

// Ticket 13: Consultancies and Partner Codes (stories 3, 4, 19 and 193 to 198), at 1440 and
// 390 px (the two projects), against the running local stack. An Admin adds a Consultancy and its
// code; a new Student is asked once, in a pop-up, and their link waits for approval; Settings is
// the way back for a Student who skipped; the Admin sees the Consultancy's Students as CSV.

test.use({ partnerCodeAsk: "keep" });

/** Every theme at every width a screen is checked at. */
const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

/** A Partner Code no other run uses: 6 to 12 letters and digits. */
function newCode(): string {
  return `E2E${String(randomInt(1e8)).padStart(8, "0")}`;
}

/** An Admin's page in its own browser, from the first Admin's kept session. */
async function adminPage(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({ ...withBase(baseURL), storageState: ADMIN_SESSION });
  const page = await context.newPage();
  await asVisitor(page);
  return page;
}

/** Add a Consultancy with this code from the Consultancies page; its name. */
async function addConsultancy(page: Page, code: string): Promise<string> {
  const name = `Himal ${code}`;
  await page.goto("/admin/consultancies");
  await page.getByRole("button", { name: "Add a Consultancy" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a Consultancy" });
  await dialog.getByLabel("Name").fill(name);
  await expect(dialog.getByLabel("Partner Code")).toHaveValue(/^HIMAL\d{2}$/);
  await dialog.getByLabel("Contact person").fill("Ram Thapa");
  await dialog.getByLabel("Phone").fill("+977 9801234567");
  await dialog.getByLabel("Partner Code").fill(code.toLowerCase());
  await dialog.getByRole("button", { name: "Add the Consultancy" }).click();
  await expect(page.getByRole("status")).toContainText(
    `${name} added. Its Partner Code ${code} is on.`,
  );
  return name;
}

/** Sign up and confirm: the Student arrives in Solvix for the first time. */
async function arriveAsNewStudent(page: Page, request: Parameters<typeof codeFor>[0]) {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  return email;
}

// These journeys go through the Admin pages and the Student pages several times; on a local
// database with many Students they can take longer than the default 30 s.
test.describe.configure({ timeout: 60_000 });

test("the sign-up page asks for no Partner Code (decision 120)", async ({ page }) => {
  await page.goto("/signup");
  await expect(page.getByLabel("Your name")).toBeVisible();
  await expect(page.getByLabel("Partner Code")).toHaveCount(0);
  await expect(page.getByText(/Consultancy/)).toHaveCount(0);
});

/** In the pop-up: a wrong code is reported, the right one (any case) names the Consultancy. */
async function enterCodeInAsk(page: Page, code: string, name: string): Promise<void> {
  const ask = page.getByRole("dialog", { name: PARTNER_CODE_ASK });
  await expect(ask).toBeVisible();
  await expect(ask.getByLabel("Partner Code")).toBeFocused();
  await expect(ask).toContainText(/then you get a \d+-day .+ Trial/);
  await ask.getByLabel("Partner Code").fill("NOSUCH99");
  await ask.getByRole("button", { name: "Add the code" }).click();
  await expect(ask.getByText("We do not know that code. Check it, or skip for now.")).toBeVisible();
  await ask.getByLabel("Partner Code").fill(code.toLowerCase());
  await ask.getByRole("button", { name: "Add the code" }).click();
  await expect(ask.getByText(`Code accepted: ${name}`)).toBeVisible();
  await expect(ask).toContainText("now waits for an Admin to approve it");
  await ask.getByRole("button", { name: "Done" }).click();
  await expect(ask).toHaveCount(0);
}

/** Settings › Consultancy shows the link waiting, with the Consultancy and the code. */
async function expectWaiting(page: Page, code: string, name: string): Promise<void> {
  await page.goto("/settings/consultancy");
  const section = page.getByRole("region", { name: "Consultancy" });
  await expect(section.getByText("Waiting for approval")).toBeVisible();
  await expect(section).toContainText(name);
  await expect(section).toContainText(code);
  await expect(section.getByLabel("Partner Code")).toHaveCount(0);
}

/** The Consultancy's page lists the Student, and its used code can no longer change. */
async function expectStudentListed(admin: Page, name: string): Promise<void> {
  await admin.goto("/admin/consultancies");
  const row = admin.getByRole("row").filter({ hasText: name });
  await expect(row).toContainText("1");
  await row.getByRole("link", { name }).click();
  await expect(admin.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(admin.getByText("1 Student joined with its Partner Code.")).toBeVisible();
  const students = admin.getByRole("region", { name: "Its Students" });
  await expect(students.getByText("Sita Gurung")).toBeVisible();
  await expect(students.getByText("Waiting for approval")).toBeVisible();
  await expect(
    admin.getByText(/Students have used this code, so it cannot be changed/),
  ).toBeVisible();
  await expect(admin.getByLabel("Change the Partner Code")).toHaveCount(0);
}

/** "Download CSV" gives the Students' file, named by the code. */
async function expectCsv(admin: Page, code: string): Promise<void> {
  const download = admin.waitForEvent("download");
  await admin.getByRole("button", { name: "Download CSV" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`${code.toLowerCase()}-students.csv`);
  const csv = await readFile(await file.path(), "utf8");
  expect(csv).toContain('"Name","Email","Partner Code","Consultancy Link"');
  expect(csv).toContain('"Sita Gurung"');
}

test("a new Student enters a Partner Code in the pop-up, once, and the link waits; the Admin sees them", async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  const admin = await adminPage(browser, baseURL);
  const code = newCode();
  const name = await addConsultancy(admin, code);
  await arriveAsNewStudent(page, request);
  await enterCodeInAsk(page, code, name);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: PARTNER_CODE_ASK })).toHaveCount(0);
  await expectWaiting(page, code, name);
  await expectStudentListed(admin, name);
  await expectCsv(admin, code);
  await admin.context().close();
});

test("a Student who skips, or presses Escape, is not asked again and can add the code in Settings", async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  const admin = await adminPage(browser, baseURL);
  const code = newCode();
  const name = await addConsultancy(admin, code);
  await admin.context().close();

  await arriveAsNewStudent(page, request);
  const ask = page.getByRole("dialog", { name: PARTNER_CODE_ASK });
  await expect(ask).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(ask).toHaveCount(0);
  await page.goto("/tests");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  await expect(ask).toHaveCount(0);

  await page.goto("/settings/consultancy");
  const section = page.getByRole("region", { name: "Consultancy" });
  await expect(section.getByText(/You are not linked to a Consultancy/)).toBeVisible();
  await section.getByLabel("Partner Code").fill("WRONG1");
  await section.getByRole("button", { name: "Send this code" }).click();
  await expect(
    section.getByText("We do not know that code. Check it with your Consultancy."),
  ).toBeVisible();
  await section.getByLabel("Partner Code").fill(code);
  await section.getByRole("button", { name: "Send this code" }).click();
  await expect(section.getByText("Waiting for approval")).toBeVisible();
  await expect(section).toContainText(name);
});

/** Switch the code on its row of the Consultancies list, and see it said. */
async function switchCode(admin: Page, name: string, said: string): Promise<void> {
  await admin.goto("/admin/consultancies");
  const row = admin.getByRole("row").filter({ hasText: name });
  await row.locator("label", { has: admin.getByRole("switch") }).click();
  await expect(admin.getByRole("status")).toContainText(said);
}

test("a code switched off cannot be used; switched on again, it can", async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  // An Admin and a new Student in one story: four admin pages and a sign-up, longer than most.
  test.slow();
  const admin = await adminPage(browser, baseURL);
  const code = newCode();
  const name = await addConsultancy(admin, code);
  await switchCode(admin, name, `${code} is off.`);

  await arriveAsNewStudent(page, request);
  const ask = page.getByRole("dialog", { name: PARTNER_CODE_ASK });
  await ask.getByLabel("Partner Code").fill(code);
  await ask.getByRole("button", { name: "Add the code" }).click();
  await expect(ask.getByText("We do not know that code. Check it, or skip for now.")).toBeVisible();
  await ask.getByRole("button", { name: "Skip for now" }).click();

  await switchCode(admin, name, `${code} is on.`);
  await admin.context().close();
  await page.goto("/settings/consultancy");
  const section = page.getByRole("region", { name: "Consultancy" });
  await section.getByLabel("Partner Code").fill(code);
  await section.getByRole("button", { name: "Send this code" }).click();
  await expect(section.getByText("Waiting for approval")).toBeVisible();
});

test.describe("as an Admin", () => {
  test.use({ storageState: ADMIN_SESSION });

  test("edits a Consultancy and changes a code no Student has used; a taken code is refused", async ({
    page,
  }) => {
    const first = newCode();
    await addConsultancy(page, first);
    const code = newCode();
    const name = await addConsultancy(page, code);
    await page.getByRole("link", { name }).click();
    await page.getByLabel("Contact person").fill("Sita Thapa");
    await page.getByLabel("Change the Partner Code").fill(first);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.locator("main").getByRole("alert")).toHaveText(
      "Another Consultancy already has this Partner Code.",
    );
    const changed = newCode();
    await page.getByLabel("Change the Partner Code").fill(changed.toLowerCase());
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Saved.");
    await page.reload();
    await expect(page.getByLabel("Contact person")).toHaveValue("Sita Thapa");
    await expect(page.getByLabel("Change the Partner Code")).toHaveValue(changed);
  });

  test("the Consultancies pages fit every width in light and dark, with 44 px targets", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "sets every width itself");
    // Ten looks of a list that grows with every run of the journeys on the local stack.
    test.setTimeout(90_000);
    const name = await addConsultancy(page, newCode());
    await page.getByRole("link", { name }).click();
    const detail = page.url();
    await page.goto("/admin/consultancies");
    await fitsEverywhere(page);
    await page.goto(detail);
    await fitsEverywhere(page);
  });
});

test("the pop-up and Settings' code box fit every width in light and dark", async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "sets every width itself");
  await arriveAsNewStudent(page, request);
  await expect(page.getByRole("dialog", { name: PARTNER_CODE_ASK })).toBeVisible();
  await fitsEverywhere(page, "[role=dialog]");
  await page.keyboard.press("Escape");
  await page.goto("/settings/consultancy");
  await fitsEverywhere(page);
});

/** Every look of this page fits (see expectFits). */
async function fitsEverywhere(page: Page, scope = "main"): Promise<void> {
  for (const look of LOOKS) await expectFits(page, look.theme, look.width, scope);
}

/** No sideways scroll at this width in this theme, and every target at least 44 px high. */
async function expectFits(page: Page, theme: string, width: number, scope = "main") {
  await page.setViewportSize({ width, height: 900 });
  // A dialog rises into place (10.7), so the measure is retried until it has arrived.
  await expect
    .poll(() => measure(page, theme, scope), { message: `${theme} at ${String(width)} px` })
    .toEqual({ sideways: false, small: 0 });
}

function measure(page: Page, theme: string, scope: string) {
  return page.evaluate(
    ({ chosen, where }) => {
      document.documentElement.dataset["theme"] = chosen;
      const root = document.querySelector(where);
      const targets =
        root === null
          ? []
          : [...root.querySelectorAll("button, input, textarea, label:has([role=switch])")];
      return {
        sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        small: targets
          .filter((one) => !(one instanceof HTMLInputElement && one.type === "checkbox"))
          .filter((one) => !(one instanceof HTMLInputElement && one.type === "hidden"))
          .map((one) => one.getBoundingClientRect())
          .filter((box) => box.width > 0 && box.height < 43.5).length,
      };
    },
    { chosen: theme, where: scope },
  );
}
