import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { asVisitor, codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./support/admin";
import { studentIdOf } from "./support/premium";

// Ticket 40 (story 190; prototype: One Student, Attempts): a Student takes a Reading Express
// Test; on their page an Admin sees the Attempt with its figure and opens the Result read only,
// as the Student sees it, with the way back to the Student and nothing that changes anything.
// The page fits every width in light and dark. Publishing tells every Student, so this runs
// with the other broadcast journeys.

test.describe.configure({ timeout: 180_000 });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

const choice = (number: number) => ({
  number,
  prompt: `Which bridge crosses the river in line ${String(number)}?`,
  options: [
    { id: "A", text: "The old bridge" },
    { id: "B", text: "The rope bridge" },
    { id: "C", text: "The rail bridge" },
  ],
  answers: ["B"],
});

function expressZip(title: string): Buffer {
  const json = {
    ...{ format: 2, module: "reading", kind: "express", title, minutes: 5 },
    reading: {
      passages: [
        {
          title: "River crossings",
          paragraphs: [{ letter: "A", text: "Walkers cross the river on the rope bridge." }],
          groups: [
            {
              type: "multiple_choice",
              instruction: "Choose the correct letter, A, B or C.",
              questions: [1, 2, 3].map(choice),
            },
          ],
        },
      ],
    },
  };
  const bytes = new TextEncoder().encode(JSON.stringify(json));
  return Buffer.from(zipFiles([{ name: "river-express/test.json", bytes }]));
}

async function adminPage(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  await asVisitor(page);
  return page;
}

/** The Admin imports and publishes a Reading Express Test; its id. */
async function published(admin: Page, title: string): Promise<string> {
  await importAndOpenTest(admin, "express.zip", expressZip(title));
  const id = /\/admin\/tests\/([0-9a-f-]{36})/.exec(admin.url())?.[1] ?? "";
  await admin.getByRole("main").getByRole("button", { name: "Publish", exact: true }).click();
  await admin
    .getByRole("dialog", { name: /^Publish “/ })
    .getByRole("button", { name: "Publish" })
    .click();
  await expect(admin.getByText("Students can take this Test.")).toBeVisible();
  return id;
}

async function confirmedStudent(page: Page, request: APIRequestContext): Promise<string> {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  return email;
}

/** Take the Express Test with the first two answers right; the Result's address. */
async function takeExpress(page: Page, testId: string): Promise<string> {
  await page.goto(`/tests/${testId}`);
  await page.getByRole("button", { name: "Start the 5-minute timer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
  if ((page.viewportSize()?.width ?? 1440) < 760)
    await page.getByRole("tab", { name: "Questions", exact: true }).click();
  for (const number of [1, 2]) {
    await page
      .getByRole("radiogroup", { name: `river in line ${String(number)}` })
      .getByText("The rope bridge")
      .click();
    await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  }
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  await page
    .getByRole("dialog", { name: "Submit your answers?" })
    .getByRole("button", { name: "Submit" })
    .click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
  return new URL(page.url()).pathname;
}

/** A Student who took the Test; their id and the Attempt's id. */
async function tookIt(page: Page, request: APIRequestContext, testId: string) {
  const email = await confirmedStudent(page, request);
  const result = await takeExpress(page, testId);
  return { studentId: await studentIdOf(email), attemptId: result.split("/").at(-1) ?? "" };
}

async function opensReadOnly(
  admin: Page,
  title: string,
  ids: { studentId: string; attemptId: string },
) {
  await admin.goto(`/admin/students/${ids.studentId}`);
  const attempts = admin.getByRole("region", { name: "Attempts" });
  await expect(attempts).toContainText(title);
  await expect(attempts).toContainText("2 of 3");
  await attempts.getByRole("link", { name: "Open the Result" }).click();
  await expect(admin).toHaveURL(`/admin/students/${ids.studentId}/results/${ids.attemptId}`);
  await expect(
    admin.getByText(
      "Sita Gurung's Result, as they see it. Read only: nothing here can be changed.",
    ),
  ).toBeVisible();
  await expect(admin.getByRole("main")).toContainText(title);
  await expect(admin.getByRole("main").getByRole("link", { name: /Tiers/ })).toHaveCount(0);
}

test("an Admin opens a Student's Result read only from their page", async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  const admin = await adminPage(browser, baseURL);
  const title = `River crossings ${String(randomInt(1e6))}`;
  const ids = await tookIt(page, request, await published(admin, title));
  await opensReadOnly(admin, title, ids);
  await fits(admin, test.info().project.name);
  await admin.getByRole("link", { name: "Sita Gurung" }).click();
  await expect(admin).toHaveURL(`/admin/students/${ids.studentId}`);
  await admin.context().close();
});

/** No sideways scroll and 44 px targets, in light and dark, at every width (desktop only). */
async function fits(page: Page, project: string): Promise<void> {
  if (project !== "broadcast-desktop") return;
  for (const look of LOOKS) {
    await page.setViewportSize({ width: look.width, height: 900 });
    await expect
      .poll(
        () =>
          page.evaluate((theme) => {
            document.documentElement.dataset["theme"] = theme;
            const boxes = [...document.querySelectorAll("main a, main button")].map((one) =>
              one.getBoundingClientRect(),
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
  await page.setViewportSize({ width: 1440, height: 900 });
}
