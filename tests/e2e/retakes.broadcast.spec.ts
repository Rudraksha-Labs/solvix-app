import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { asVisitor, codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./support/admin";

// Ticket 35 (stories 64 to 66, 70, 137 and 140; decision 123; prototype: Start page of a Test
// taken before, a Result of a retake, Results with "attempt 2 of 2", a Test card with "Take again
// to improve"): a Student takes a Reading Express Mock, sees on its start page how many times and
// the last score, presses "Take it again" and confirms, finishes it, and sees the comparison with
// last time and "Take this Test again"; both Results stay in the list as "attempt 1 of 2" and
// "attempt 2 of 2". Another Student sees none of it. Publishing tells every Student, so this runs
// with the other broadcast journeys.

test.describe.configure({ timeout: 180_000 });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

const choice = (number: number) => ({
  number,
  prompt: `Which lane leads to the boathouse in line ${String(number)}?`,
  options: [
    { id: "A", text: "The willow lane" },
    { id: "B", text: "The river lane" },
    { id: "C", text: "The orchard lane" },
  ],
  answers: ["B"],
});

function expressZip(title: string): Buffer {
  const json = {
    ...{ format: 2, module: "reading", kind: "express", title, minutes: 5 },
    reading: {
      passages: [
        {
          title: "The boathouse",
          paragraphs: [{ letter: "A", text: "The boathouse stands at the end of the river lane." }],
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
  return Buffer.from(zipFiles([{ name: "boathouse-express/test.json", bytes }]));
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

/** Press the start page's button, confirm, answer this many right, submit; the Result's address. */
async function takeIt(page: Page, button: string, right: number): Promise<string> {
  await page.getByRole("button", { name: button }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
  if ((page.viewportSize()?.width ?? 1440) < 760)
    await page.getByRole("tab", { name: "Questions", exact: true }).click();
  for (let number = 1; number <= right; number += 1) {
    await page
      .getByRole("radiogroup", { name: `boathouse in line ${String(number)}` })
      .getByText("The river lane")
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
  const size = page.viewportSize();
  for (const look of LOOKS) {
    await page.setViewportSize({ width: look.width, height: 900 });
    await expect
      .poll(
        () =>
          page.evaluate((theme) => {
            document.documentElement.dataset["theme"] = theme;
            const small = [...document.querySelectorAll("main a, main button")].filter((one) => {
              const box = one.getBoundingClientRect();
              return box.width > 0 && box.height < 43.5;
            });
            return {
              sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
              small: small.map((one) => one.textContent.trim().slice(0, 40)),
            };
          }, look.theme),
        { message: `${look.theme} at ${String(look.width)} px` },
      )
      .toEqual({ sideways: false, small: [] });
  }
  if (size !== null) await page.setViewportSize(size);
}

const COMPARED = "Compared with last time";

/** The start page of a Test taken once: how many times, the last score, "Take it again". */
async function startPageSaysTaken(page: Page, testId: string): Promise<void> {
  await page.goto(`/tests/${testId}`);
  const main = page.getByRole("main");
  await expect(main.getByText("You have taken this once.")).toBeVisible();
  await expect(main.getByText(/Last score 1 of 3\./)).toBeVisible();
  await expect(main.getByText(/your earlier Results are kept/)).toBeVisible();
  await expect(main.getByRole("button", { name: /minute timer/ })).toHaveCount(0);
  await fits(page);
}

/** The retake's Result: the comparison and "Take this Test again". */
async function comparedWithLastTime(page: Page, testId: string): Promise<void> {
  const main = page.getByRole("main");
  await expect(main.getByRole("region", { name: COMPARED })).toHaveText(
    /^You improved: 1 of 3 last time \(Today, \d\d:\d\d\), 3 of 3 now\. You have taken this Test 2 times\.$/,
  );
  await expect(main.getByRole("link", { name: "Take this Test again" })).toHaveAttribute(
    "href",
    `/tests/${testId}`,
  );
  await expect(main.getByText(/Your earlier Results are kept/)).toBeVisible();
  await fits(page);
}

/** Both Results listed, "attempt 2 of 2" first, each opening its own Result. */
async function listedWithAttempts(page: Page, title: string, addresses: readonly string[]) {
  await page.goto("/results");
  const rows = page
    .getByRole("main")
    .getByRole("region", { name: /Express Mocks/ })
    .getByRole("link")
    .filter({ hasText: title });
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("attempt 2 of 2");
  await expect(rows.nth(0)).toHaveAttribute("href", addresses[1] ?? "");
  await expect(rows.nth(1)).toContainText("attempt 1 of 2");
  await expect(rows.nth(1)).toHaveAttribute("href", addresses[0] ?? "");
  await fits(page);
  await rows.nth(1).click();
  await expect(page).toHaveURL((url) => url.pathname === addresses[0]);
  await expect(page.getByRole("main").getByLabel("1 of 3 correct")).toBeVisible();
  await expect(page.getByRole("main").getByRole("region", { name: COMPARED })).toHaveCount(0);
}

/** The Test's card on the Tests page offers "Take again to improve". */
async function cardOffersAgain(page: Page, title: string): Promise<void> {
  await page.goto("/tests?module=reading");
  const card = page.getByRole("main").getByRole("link").filter({ hasText: title });
  await expect(card).toContainText("Take again to improve");
  await expect(card).toContainText("Taken 2 times");
}

/** Another Student sees none of it: not the Result, not "taken" on the start page. */
async function hiddenFromOthers(
  context: { browser: Browser; baseURL: string | undefined; request: APIRequestContext },
  testId: string,
  address: string,
): Promise<void> {
  const own = await context.browser.newContext(withBase(context.baseURL));
  const other = await own.newPage();
  await asVisitor(other);
  await confirmedStudent(other, context.request);
  await other.goto(`/tests/${testId}`);
  await expect(other.getByRole("button", { name: "Start the 5-minute timer" })).toBeVisible();
  await expect(other.getByText(/You have taken this/)).toHaveCount(0);
  await other.goto(address);
  await expect(other.getByRole("heading", { name: "This piece is missing" })).toBeVisible();
  await own.close();
}

test("a retake is compared with last time and both Results stay, as attempt 1 and 2 of 2", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const title = `The boathouse ${String(randomInt(1e9))}`;
  const testId = await published(browser, baseURL, title);
  await confirmedStudent(page, request);
  await page.goto(`/tests/${testId}`);
  const first = await takeIt(page, "Start the 5-minute timer", 1);
  await expect(page.getByRole("main").getByRole("region", { name: COMPARED })).toHaveCount(0);
  await expect(
    page.getByRole("main").getByRole("link", { name: "Take this Test again" }),
  ).toBeVisible();

  await startPageSaysTaken(page, testId);
  const second = await takeIt(page, "Take it again", 3);
  await comparedWithLastTime(page, testId);
  await listedWithAttempts(page, title, [first, second]);
  await cardOffersAgain(page, title);
  await hiddenFromOthers({ browser, baseURL, request }, testId, second);
});
