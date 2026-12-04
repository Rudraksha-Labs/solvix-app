import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./support/admin";
import { givePremium } from "./support/premium";

// Ticket 23 (stories 118 to 126, 135, 136 and 273; prototype: Result: Reading Module Mock on Plus
// and on Max): a Student submits a Reading Module Mock and sees an estimated Band Score, called an
// estimate, the breakdown by Question Type and every question right or wrong in words. On Max
// each question says why the answer is right and why a chosen option is wrong; on Plus that is
// locked, with a way to the Tiers. The reveal is complete at once with less motion, and every
// width fits. Publishing tells every Student, so this runs with the other broadcast journeys.

test.describe.configure({ timeout: 180_000 });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

const WHY = "Paragraph B says the stalls open once the sun has set.";
const WHY_NOT = "The passage says they stay open late.";

function passage(index: number, from: number, count: number) {
  const numbers = Array.from({ length: count }, (_, at) => from + at);
  return {
    title: `Passage title ${String(index + 1)}`,
    paragraphs: ["A", "B", "C"].map((letter) => ({
      letter,
      text: `Night markets open after dark in many towns. Paragraph ${letter} says more about the stalls.`,
    })),
    groups: [
      {
        type: "multiple_choice",
        instruction: "Choose the correct letter, A, B or C.",
        questions: numbers.map((number) => ({
          number,
          prompt: `Question ${String(number)} about the markets?`,
          options: [
            { id: "A", text: "They close early", whyNot: WHY_NOT },
            { id: "B", text: "They open after dark" },
            { id: "C", text: "They sell only clothes" },
          ],
          answers: ["B"],
          explanation: WHY,
          source: "B",
        })),
      },
    ],
  };
}

function moduleZip(title: string): Buffer {
  const test = {
    format: 2,
    module: "reading",
    kind: "module",
    title,
    minutes: 60,
    reading: { passages: [passage(0, 1, 13), passage(1, 14, 13), passage(2, 27, 14)] },
  };
  const bytes = new TextEncoder().encode(JSON.stringify(test));
  return Buffer.from(zipFiles([{ name: "results-module/test.json", bytes }]));
}

async function publishedModuleTest(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  await importAndOpenTest(
    page,
    "results.zip",
    moduleZip(`Market results ${String(randomInt(1e9))}`),
  );
  const testId = /\/admin\/tests\/([0-9a-f-]{36})/.exec(page.url())?.[1] ?? "";
  await page.getByRole("main").getByRole("button", { name: "Publish", exact: true }).click();
  await page
    .getByRole("dialog", { name: /^Publish “/ })
    .getByRole("button", { name: "Publish" })
    .click();
  await expect(page.getByText("Students can take this Test.")).toBeVisible();
  await context.close();
  return testId;
}

/** A confirmed Student on the Tier of this rank. */
async function studentOn(page: Page, request: APIRequestContext, rank: 1 | 2): Promise<void> {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  await givePremium(email, rank, 30);
}

const isPhone = (page: Page): boolean => (page.viewportSize()?.width ?? 1440) < 760;

/** Answer question 1 right and question 2 wrong, submit, and land on the Result. */
async function takeAndSubmit(page: Page, testId: string): Promise<void> {
  await page.goto(`/tests/${testId}`);
  await page.getByRole("button", { name: "Start the 60-minute timer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
  if (isPhone(page)) await page.getByRole("tab", { name: "Questions", exact: true }).click();
  const question = (number: number) =>
    page.getByRole("radiogroup", { name: `Question ${String(number)} about` });
  await question(1).getByText("They open after dark").click();
  await question(2).getByText("They close early").click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  await page
    .getByRole("dialog", { name: "Submit your answers?" })
    .getByRole("button", { name: "Submit" })
    .click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
}

const answers = (page: Page) => page.getByRole("region", { name: "Your answers" });
const row = (page: Page, number: number) =>
  answers(page)
    .getByRole("listitem")
    .nth(number - 1);

/** The estimate, the breakdown and each question right or wrong, in words. */
async function bandAndRows(page: Page): Promise<void> {
  await expect(page.getByLabel("Estimated Band Score 1.0")).toBeVisible();
  await expect(page.getByText("An estimate, not an official IELTS score.")).toBeVisible();
  await expect(page.getByRole("region", { name: "By Question Type" })).toBeVisible();
  await expect(answers(page).getByText("Correct", { exact: true })).toHaveCount(1);
  await expect(answers(page).getByText("Wrong", { exact: true })).toHaveCount(39);
  await expect(row(page, 2)).toContainText("Correct answerB. They open after dark");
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

test("a Student on Max sees the estimated Band Score and why each answer is right", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const size = page.viewportSize();
  await studentOn(page, request, 2);
  const testId = await publishedModuleTest(browser, baseURL);
  await takeAndSubmit(page, testId);
  await bandAndRows(page);
  await expect(row(page, 1)).toContainText(`Why this is right${WHY} (paragraph B)`);
  await expect(row(page, 2)).toContainText(`Why your answer is wrong${WHY_NOT}`);
  await expect(page.getByRole("link", { name: /with Max|with Plus|See the Tiers/ })).toHaveCount(0);
  await fits(page);
  if (size !== null) await page.setViewportSize(size);
});

test("a Student on Plus sees why-this-is-right locked, with a way to the Tiers", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  await studentOn(page, request, 1);
  const testId = await publishedModuleTest(browser, baseURL);
  await takeAndSubmit(page, testId);
  await bandAndRows(page);
  await expect(page.getByText("Why this is right")).toHaveCount(0);
  const lock = row(page, 2).getByRole("link", { name: "See why with Max" });
  await expect(lock).toHaveAttribute("href", "/tiers");
  await expect(row(page, 1).getByRole("link")).toHaveCount(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.getByLabel("Estimated Band Score 1.0")).toContainText("1.0");
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await expect(page.locator("canvas")).toHaveCount(0);
});
