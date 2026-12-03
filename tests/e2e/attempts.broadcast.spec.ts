import { randomInt, randomUUID } from "node:crypto";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { asVisitor, codeFor, expect, logIn, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, withBase } from "./support/admin";

// Ticket 19 (stories 70 to 82 and 85): a Student opens a published Reading Test's start page,
// confirms "Start the test now?", answers Multiple Choice on the plain test screen, leaves and
// comes back to the same answers and the time really left, submits, and sees each question right
// or wrong. At 1440 and 390 px against the running local stack. Publishing tells every Student,
// so this runs with the other broadcast journeys.

const SECRET = "E2E-SECRET-EXPLANATION";

// Each journey signs a Student up and imports and publishes a Test first.
test.describe.configure({ timeout: 120_000 });
const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

function marketsZip(title: string): Buffer {
  const test = {
    format: 2,
    module: "reading",
    kind: "express",
    title,
    minutes: 5,
    reading: {
      passages: [
        {
          title: "After dark",
          paragraphs: [
            { letter: "A", text: "Night markets open after dark in many towns." },
            { letter: "B", text: "Most stalls sell food, and some sell clothes." },
          ],
          groups: [
            {
              type: "multiple_choice",
              instruction: "Choose the correct letter, A, B or C.",
              questions: [1, 2, 3].map((number) => ({
                number,
                prompt: `What does paragraph ${String(number)} say?`,
                options: [
                  { id: "A", text: "Markets close early", whyNot: SECRET },
                  { id: "B", text: "Markets open after dark" },
                  { id: "C", text: "Markets sell only clothes" },
                ],
                answers: ["B"],
                explanation: SECRET,
                source: "A",
              })),
            },
          ],
        },
      ],
    },
  };
  const bytes = new TextEncoder().encode(JSON.stringify(test));
  return Buffer.from(zipFiles([{ name: "night-markets/test.json", bytes }]));
}

/** An Admin imports and publishes the Test; its id. */
async function publishedTest(browser: Browser, baseURL: string | undefined): Promise<string> {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  const title = `Night markets ${String(randomInt(1e9))}`;
  await page.goto("/admin/tests/import");
  await page.getByLabel("A .zip, or the files of one Test folder").setInputFiles({
    name: "markets.zip",
    mimeType: "application/zip",
    buffer: marketsZip(title),
  });
  await page.getByRole("button", { name: "Import" }).click();
  await page.getByRole("link", { name: "Open the Test" }).click();
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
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

async function confirmedStudent(page: Page, request: APIRequestContext): Promise<string> {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  return email;
}

/** No sideways scroll and 44 px targets, in light and dark, at every width. */
async function expectFits(page: Page, targets: string): Promise<void> {
  for (const look of LOOKS) {
    await page.setViewportSize({ width: look.width, height: 900 });
    await expect
      .poll(
        () =>
          page.evaluate(
            ([theme, selector]) => {
              document.documentElement.dataset["theme"] = theme;
              const boxes = [...document.querySelectorAll(selector)].map((one) =>
                one.getBoundingClientRect(),
              );
              return {
                sideways:
                  document.documentElement.scrollWidth > document.documentElement.clientWidth,
                small: boxes.filter((box) => box.width > 0 && box.height < 43.5).length,
              };
            },
            [look.theme, targets] as const,
          ),
        { message: `${look.theme} at ${String(look.width)} px` },
      )
      .toEqual({ sideways: false, small: 0 });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

function question(page: Page, number: number) {
  const words = `paragraph ${String(number)} say`;
  return page.getByRole("radiogroup", { name: words });
}

/** The start page says what is inside and what it uses; Escape starts nothing. */
async function startThroughThePage(page: Page, testId: string): Promise<string> {
  await page.goto(`/tests/${testId}`);
  await expect(page.getByRole("heading", { name: "What is inside" })).toBeVisible();
  await expect(page.getByText("One passage: “After dark”")).toBeVisible();
  await expect(page.getByText("Multiple Choice: 3 questions")).toBeVisible();
  await expect(page.getByText("The timer cannot be paused.")).toBeVisible();
  await expect(
    page.getByText(/Uses 1 of this month's Express Mocks\. You have \d+ left/),
  ).toBeVisible();
  await expectFits(page, "main a, main button");
  const start = page.getByRole("button", { name: "Start the 5-minute timer" });
  await start.click();
  const ask = page.getByRole("dialog", { name: "Start the test now?" });
  await expect(ask).toContainText("cannot be paused");
  await page.keyboard.press("Escape");
  await expect(ask).toBeHidden();
  expect(page.url()).toContain(`/tests/${testId}`);
  await start.click();
  await ask.getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
  return page.url();
}

/** Answer one question, then leave and come back to the same answer. */
async function answerLeaveAndReturn(page: Page, attemptUrl: string): Promise<void> {
  await expect(page.getByRole("timer", { name: "Time left" })).toContainText(/^\s*[45]:\d\d/);
  await expect(page.getByRole("navigation")).toHaveCount(0);
  expect(await page.content()).not.toContain(SECRET);
  await question(page, 1).getByText("Markets open after dark").click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await expect(page.getByText("1 of 3 answered")).toBeVisible();
  await expectFits(page, "main label, header button, footer button");
  await page.reload();
  await expect(
    question(page, 1).getByRole("radio", { name: /Markets open after dark/ }),
  ).toBeChecked();
  await page.getByRole("button", { name: "Leave test" }).click();
  const leave = page.getByRole("dialog", { name: "Leave the test?" });
  await expect(leave).toContainText("The timer keeps running");
  await leave.getByRole("button", { name: "Leave test" }).click();
  await expect(page.getByText("Left running")).toBeVisible();
  await page.goto("/tests");
  await page.getByRole("link", { name: "Continue the test" }).click();
  await expect(page).toHaveURL(attemptUrl);
}

/** Submit, asked first, and see each question right or wrong; the test cannot open again. */
async function submitAndSee(page: Page, attemptUrl: string): Promise<void> {
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  const submit = page.getByRole("dialog", { name: "Submit your answers?" });
  await expect(submit).toContainText("2 of 3 questions are unanswered: 2, 3.");
  await submit.getByRole("button", { name: "Submit" }).click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
  await expect(page.getByText("1 of 3 right")).toBeVisible();
  const list = page.getByRole("list", { name: "Your answers" });
  await expect(list.getByText("Correct")).toHaveCount(1);
  await expect(list.getByText("Wrong")).toHaveCount(2);
  await page.goto(attemptUrl);
  await expect(page).toHaveURL(/\/results\//);
}

test("a Student starts a test, comes back to it, submits and sees right and wrong", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  await confirmedStudent(page, request);
  const testId = await publishedTest(browser, baseURL);
  const attemptUrl = await startThroughThePage(page, testId);
  await answerLeaveAndReturn(page, attemptUrl);
  await submitAndSee(page, attemptUrl);
});

test("an unconfirmed Student is asked to confirm before starting", async ({
  page,
  browser,
  baseURL,
}) => {
  const email = newEmail();
  await signUp(page, email);
  await page.goto("/login");
  await logIn(page, email);
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  const testId = await publishedTest(browser, baseURL);
  await page.goto(`/tests/${testId}`);
  await expect(
    page.getByRole("main").getByText("Confirm your email before your first test."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Start the .*timer/ })).toHaveCount(0);
});

/** A page in a context of its own, from its own address. */
async function newVisitor(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext(withBase(baseURL));
  const page = await context.newPage();
  await asVisitor(page);
  return page;
}

test("another Student's Attempt and an unknown Test are not found", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  await confirmedStudent(page, request);
  const testId = await publishedTest(browser, baseURL);
  await page.goto(`/tests/${testId}`);
  await page.getByRole("button", { name: "Start the 5-minute timer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\//);
  const attemptId = page.url().split("/").pop() ?? "";

  const other = await newVisitor(browser, baseURL);
  await confirmedStudent(other, request);
  for (const address of [
    `/attempts/${attemptId}`,
    `/results/${attemptId}`,
    `/tests/${randomUUID()}`,
  ]) {
    // The page streams behind its loading shape, so "not found" is the page, not the status.
    await other.goto(address);
    await expect(other.getByRole("heading", { name: "This piece is missing" })).toBeVisible();
    await expect(other.getByText("Night markets")).toHaveCount(0);
  }
  await other.context().close();

  const visitor = await newVisitor(browser, baseURL);
  await visitor.goto(`/attempts/${attemptId}`);
  await expect(visitor).toHaveURL(/\/login/);
  await visitor.context().close();
});
