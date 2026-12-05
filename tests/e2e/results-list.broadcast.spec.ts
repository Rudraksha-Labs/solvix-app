import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { asVisitor, codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./support/admin";

// Ticket 34 (stories 137, 139 and 270; decision 131; prototype: Results): a new Student is
// invited to a first test; after taking one Express Test twice, both Attempts are listed newest
// first in the Express Mocks box, each opening its own Result unchanged; the Module filter is part
// of the address and applies to both boxes; another Student cannot open the Result. The page fits
// every width in light and dark. Publishing tells every Student, so this runs with the other
// broadcast journeys.

test.describe.configure({ timeout: 180_000 });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

const choice = (number: number) => ({
  number,
  prompt: `Which road leads to the ferry in line ${String(number)}?`,
  options: [
    { id: "A", text: "The hill road" },
    { id: "B", text: "The harbour road" },
    { id: "C", text: "The mill road" },
  ],
  answers: ["B"],
});

function expressZip(title: string): Buffer {
  const json = {
    ...{ format: 2, module: "reading", kind: "express", title, minutes: 5 },
    reading: {
      passages: [
        {
          title: "Ferry mornings",
          paragraphs: [{ letter: "A", text: "The ferry leaves from the end of the harbour road." }],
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
  return Buffer.from(zipFiles([{ name: "ferry-express/test.json", bytes }]));
}

/** An Admin imports and publishes a Reading Express Test; its id. */
async function published(browser: Browser, baseURL: string | undefined, title: string) {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  await importAndOpenTest(page, "express.zip", expressZip(title));
  const id = /\/admin\/tests\/([0-9a-f-]{36})/.exec(page.url())?.[1] ?? "";
  await page.getByRole("main").getByRole("button", { name: "Publish", exact: true }).click();
  await page
    .getByRole("dialog", { name: /^Publish “/ })
    .getByRole("button", { name: "Publish" })
    .click();
  await expect(page.getByText("Students can take this Test.")).toBeVisible();
  await context.close();
  return id;
}

async function confirmedStudent(page: Page, request: APIRequestContext): Promise<void> {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
}

/** Take the Express Test with this many questions right (from the first), submit; its address. */
async function takeExpress(page: Page, testId: string, right: number): Promise<string> {
  await page.goto(`/tests/${testId}`);
  // A retake's button reads "Take it again" (ticket 35).
  await page.getByRole("button", { name: /^(Start the 5-minute timer|Take it again)$/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
  if ((page.viewportSize()?.width ?? 1440) < 760)
    await page.getByRole("tab", { name: "Questions", exact: true }).click();
  for (let number = 1; number <= right; number += 1) {
    await page
      .getByRole("radiogroup", { name: `ferry in line ${String(number)}` })
      .getByText("The harbour road")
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

/** No sideways scroll and 44 px targets, in light and dark, at every width. */
async function fits(page: Page): Promise<void> {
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
}

/** A new Student with no Results is invited to a first test. */
async function invited(page: Page): Promise<void> {
  const size = page.viewportSize();
  await page.goto("/results");
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { name: "Your first Result is one mock away" }),
  ).toBeVisible();
  await expect(main.getByRole("link", { name: /Find a test/ })).toHaveAttribute("href", "/tests");
  await fits(page);
  if (size !== null) await page.setViewportSize(size);
}

/** Both Attempts listed newest first in the Express Mocks box, each with its own address. */
async function listed(page: Page, title: string, addresses: readonly string[]): Promise<void> {
  const size = page.viewportSize();
  await page.goto("/results");
  const main = page.getByRole("main");
  await expect(main.getByRole("status")).toHaveText("2 Results");
  const rows = main
    .getByRole("region", { name: /Express Mocks/ })
    .getByRole("link")
    .filter({ hasText: title });
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveAttribute("href", addresses[1] ?? "");
  await expect(rows.nth(0)).toContainText("3 of 3");
  await expect(rows.nth(0)).toContainText(/Express Mock · Today, \d\d:\d\d · /);
  await expect(rows.nth(1)).toHaveAttribute("href", addresses[0] ?? "");
  await expect(rows.nth(1)).toContainText("1 of 3");
  await expect(main.getByRole("region", { name: /Module Mocks/ })).toContainText(
    "No Module Mocks yet.",
  );
  await fits(page);
  if (size !== null) await page.setViewportSize(size);
}

/** The Module filter is part of the address and applies to both boxes. */
async function filtered(page: Page): Promise<void> {
  const main = page.getByRole("main");
  await main.getByRole("link", { name: "Listening" }).click();
  await expect(page).toHaveURL(/\/results\?module=listening$/);
  await expect(main.getByText("No Express Mocks in Listening yet.")).toBeVisible();
  await expect(main.getByText("No Module Mocks in Listening yet.")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/results$/);
}

/** Another Student sees none of it and cannot open the Result. */
async function hiddenFromOthers(
  {
    browser,
    baseURL,
    request,
  }: { browser: Browser; baseURL: string | undefined; request: APIRequestContext },
  title: string,
  address: string,
): Promise<void> {
  const context = await browser.newContext(withBase(baseURL));
  const other = await context.newPage();
  await asVisitor(other);
  await confirmedStudent(other, request);
  await other.goto("/results");
  await expect(other.getByText(title)).toHaveCount(0);
  await other.goto(address);
  await expect(other.getByRole("heading", { name: "This piece is missing" })).toBeVisible();
  await context.close();
}

test("every Attempt is listed newest first, opens its own Result, and the filter applies to both boxes", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const title = `Ferry mornings ${String(randomInt(1e9))}`;
  const testId = await published(browser, baseURL, title);
  await confirmedStudent(page, request);
  await invited(page);
  const addresses = [await takeExpress(page, testId, 1), await takeExpress(page, testId, 3)];
  await listed(page, title, addresses);
  await filtered(page);

  await page.getByRole("main").getByRole("link").filter({ hasText: title }).nth(1).click();
  await expect(page).toHaveURL((url) => url.pathname === addresses[0]);
  await expect(page.getByRole("main").getByLabel("1 of 3 correct")).toBeVisible();

  await page.goto("/results?unknown=1");
  await expect(page.getByRole("heading", { name: "This piece is missing" })).toBeVisible();
  await hiddenFromOthers({ browser, baseURL, request }, title, addresses[0] ?? "");
});

test("with less motion nothing moves on the Results page", async ({ page, request }) => {
  await confirmedStudent(page, request);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/results");
  await expect(page.getByRole("heading", { name: "Results", level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
