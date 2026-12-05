import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Page, Response } from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { asVisitor, codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./support/admin";

// Ticket 44 (story 85; Definition of Done, Answers stay hidden): everything the browser receives
// while a Student takes a Reading and a Writing test (the page, its data, every save's answer,
// a reload) holds no accepted answer, Explanation, "why not" reason or Model Answer. Each is a
// word found nowhere else in the Test, so finding it anywhere is a leak. Publishing tells every
// Student, so this runs with the other broadcast journeys.

const ACCEPTED = "zephyrquill";
const EXPLANATION = "E2E-SWEEP-EXPLANATION";
const WHY_NOT = "E2E-SWEEP-WHY-NOT";
const MODEL_ANSWER = "E2E-SWEEP-MODEL-ANSWER";
const HIDDEN = [ACCEPTED, EXPLANATION, WHY_NOT, MODEL_ANSWER];

test.describe.configure({ timeout: 120_000 });

function readingZip(title: string): Buffer {
  const test = {
    format: 2,
    module: "reading",
    kind: "express",
    title,
    minutes: 5,
    reading: {
      passages: [
        {
          title: "Harbour lights",
          paragraphs: [{ letter: "A", text: "The harbour lights are switched on at dusk." }],
          groups: [
            {
              type: "multiple_choice",
              instruction: "Choose the correct letter, A, B or C.",
              questions: [
                {
                  number: 1,
                  prompt: "When are the lights switched on?",
                  options: [
                    { id: "A", text: "At dawn", whyNot: WHY_NOT },
                    { id: "B", text: "At dusk" },
                    { id: "C", text: "At noon" },
                  ],
                  answers: ["B"],
                  explanation: EXPLANATION,
                  source: "A",
                },
              ],
            },
            {
              type: "sentence_completion",
              instruction: "Complete the sentence. Choose ONE WORD for the answer.",
              wordLimit: 1,
              questions: [
                {
                  number: 2,
                  prompt: "The lights are looked after by a ____.",
                  answers: [ACCEPTED],
                  explanation: EXPLANATION,
                  source: "A",
                },
              ],
            },
          ],
        },
      ],
    },
  };
  return zipOf("harbour", test);
}

function writingZip(title: string): Buffer {
  const test = {
    format: 2,
    module: "writing",
    kind: "express",
    title,
    minutes: 10,
    writing: {
      tasks: [
        {
          task: 1,
          text: "Write a short note to a friend about a harbour you visited.",
          minWords: 50,
          modelAnswer: `${MODEL_ANSWER} Dear Ram, last week I visited the old harbour by the lake.`,
        },
      ],
    },
  };
  return zipOf("harbour-note", test);
}

function zipOf(folder: string, test: unknown): Buffer {
  const bytes = new TextEncoder().encode(JSON.stringify(test));
  return Buffer.from(zipFiles([{ name: `${folder}/test.json`, bytes }]));
}

/** An Admin imports and publishes a Test; its id. */
async function published(browser: Browser, baseURL: string | undefined, zip: Buffer) {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  await importAndOpenTest(page, "sweep.zip", zip);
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

async function confirmedStudent(page: Page, request: APIRequestContext): Promise<void> {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
}

/** Every body the browser receives from now on, as text (redirects and media have none). */
function recordBodies(page: Page): string[] {
  const bodies: string[] = [];
  const keep = async (response: Response): Promise<void> => {
    const type = response.headers()["content-type"] ?? "";
    if (/audio|video|image|font/.test(type)) return;
    bodies.push(await response.text().catch(() => ""));
  };
  page.on("response", (response) => {
    void keep(response);
  });
  return bodies;
}

async function start(page: Page, testId: string, minutes: number): Promise<void> {
  await page.goto(`/tests/${testId}`);
  await page.getByRole("button", { name: `Start the ${String(minutes)}-minute timer` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
}

async function saved(page: Page): Promise<void> {
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
}

/** What the page shows is in what was recorded (so the sweep saw it), and nothing hidden is. */
function expectNothingHidden(bodies: readonly string[], shown: string): void {
  const everything = bodies.join("\n");
  expect(everything).toContain(shown);
  for (const hidden of HIDDEN) expect(everything, hidden).not.toContain(hidden);
}

test("a Reading and a Writing test send no answer, explanation or Model Answer to the browser", async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  const suffix = String(randomInt(1e9));
  const readingId = await published(browser, baseURL, readingZip(`Harbour lights ${suffix}`));
  const writingId = await published(browser, baseURL, writingZip(`Harbour note ${suffix}`));
  await asVisitor(page);
  await confirmedStudent(page, request);
  const bodies = recordBodies(page);

  await start(page, readingId, 5);
  if ((page.viewportSize()?.width ?? 0) < 700)
    await page.getByRole("tab", { name: "Questions", exact: true }).click();
  await page.getByRole("radiogroup").first().getByText("At dawn").click();
  await saved(page);
  await page.getByRole("textbox", { name: "Answer to question 2" }).fill("keeper");
  await saved(page);
  await page.reload();
  await expect(page.getByRole("timer", { name: "Time left" })).toBeVisible();
  expectNothingHidden(bodies, "switched on at dusk");
  expectNothingHidden([await page.content()], "switched on at dusk");

  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  await page
    .getByRole("dialog", { name: "Submit your answers?" })
    .getByRole("button", { name: "Submit" })
    .click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
  await page.waitForLoadState("networkidle");

  bodies.length = 0;
  await start(page, writingId, 10);
  await page.getByRole("textbox").first().fill("Dear Ram, the harbour was lovely at night.");
  await saved(page);
  await page.reload();
  await expect(page.getByRole("timer", { name: "Time left" })).toBeVisible();
  expectNothingHidden(bodies, "a harbour you visited");
  expectNothingHidden([await page.content()], "a harbour you visited");
});
