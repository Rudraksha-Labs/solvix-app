import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Locator, Page } from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./support/admin";

// Ticket 21 (stories 92, 93, 125, 126 and 272; prototype: Reading test, gap questions): a
// Student types into the gaps of an Express Mock: inside the sentence, and inside a summary with
// its numbered flags. A filled gap is violet, never green or red; the gap stays in view above the
// strip; the answers survive a reload; the strip goes to a gap; every width fits. After
// submitting, a gap answer over the word limit is wrong and says why. Publishing tells every
// Student, so this runs with the other broadcast journeys.

test.describe.configure({ timeout: 150_000 });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

function streetsZip(title: string): Buffer {
  const test = {
    format: 2,
    module: "reading",
    kind: "express",
    title,
    minutes: 5,
    reading: {
      passages: [
        {
          title: "Streets for people",
          paragraphs: [
            {
              letter: "A",
              text: "Trams once ran down the middle of every street, and cyclists kept to the side.",
            },
            { letter: "B", text: "Growing tram networks were later replaced by engines." },
          ],
          groups: [
            {
              type: "sentence_completion",
              wordLimit: 2,
              instruction:
                "Complete the sentences. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
              questions: [
                {
                  number: 1,
                  prompt: "Trams once ran down the ____ of the street.",
                  answers: ["(the) middle"],
                },
                { number: 2, prompt: "Cyclists kept to the ____.", answers: ["side"] },
                { number: 3, prompt: "Every ____ had trams.", answers: ["street"] },
              ],
            },
            {
              type: "summary_completion",
              wordLimit: 1,
              instruction: "Complete the summary below.",
              text: "Growing {4} networks were later\nreplaced by {5}.",
              questions: [
                { number: 4, answers: ["tram"] },
                { number: 5, answers: ["engines"] },
              ],
            },
          ],
        },
      ],
    },
  };
  const bytes = new TextEncoder().encode(JSON.stringify(test));
  return Buffer.from(zipFiles([{ name: "streets/test.json", bytes }]));
}

async function publishedTest(browser: Browser, baseURL: string | undefined): Promise<string> {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  await importAndOpenTest(page, "streets.zip", streetsZip(`Streets ${String(randomInt(1e9))}`));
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

async function started(page: Page, testId: string): Promise<void> {
  await page.goto(`/tests/${testId}`);
  await page.getByRole("button", { name: "Start the 5-minute timer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
}

const isPhone = (page: Page): boolean => (page.viewportSize()?.width ?? 1440) < 760;
const gap = (page: Page, number: number): Locator =>
  page.getByRole("textbox", { name: `Answer to question ${String(number)}` });
const square = (page: Page, number: number) => page.locator(`[data-square="${String(number)}"]`);

async function showQuestions(page: Page): Promise<void> {
  if (isPhone(page)) await page.getByRole("tab", { name: "Questions", exact: true }).click();
}

/** The gap is on screen and clear of the strip at the foot. */
async function inViewAboveTheStrip(page: Page, field: Locator): Promise<void> {
  await expect(field).toBeInViewport({ ratio: 1 });
  const [box, foot] = await Promise.all([
    field.boundingBox(),
    page.getByRole("contentinfo").boundingBox(),
  ]);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(foot?.y ?? 0);
}

/** Type into the sentences' gaps and a summary's gap; the word limit is shown. */
async function typeAnswers(page: Page): Promise<void> {
  await showQuestions(page);
  const sentences = page.getByRole("region", { name: "Questions 1 to 3: Sentence Completion" });
  await expect(sentences).toContainText("NO MORE THAN TWO WORDS");
  await expect(sentences.getByText("Trams once ran down the")).toBeVisible();
  await gap(page, 1).fill("The middle.");
  await gap(page, 2).fill("very far side kerb");
  const summary = page.getByRole("region", { name: "Questions 4 to 5: Summary Completion" });
  await expect(summary).toContainText("One word at most for each answer.");
  await gap(page, 5).click();
  await inViewAboveTheStrip(page, gap(page, 5));
  await page.keyboard.type("engines");
  await summary.getByRole("button", { name: "Flag question 4 to come back to" }).click();
  await expect(square(page, 1)).toHaveAccessibleName("Question 1, answered");
  await expect(square(page, 5)).toHaveAccessibleName("Question 5, answered");
  await expect(square(page, 4)).toHaveAccessibleName("Question 4, not answered, flagged");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
}

/** A filled gap is violet: no green or red on the gaps, and nothing moving (decision 133). */
async function violetGaps(page: Page): Promise<void> {
  await page.locator(":focus").blur();
  const found = await page.evaluate(() => {
    const colourOf = (token: string): string => {
      const probe = document.createElement("i");
      probe.style.color = `var(${token})`;
      document.body.append(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    };
    const banned = ["--ok", "--bad", "--ok-soft", "--bad-soft", "--reading", "--reading-soft"].map(
      colourOf,
    );
    const gaps = [...document.querySelectorAll("input[type=text]")].map((field) =>
      getComputedStyle(field),
    );
    const filled = document.querySelector("input[data-has]");
    const style = filled ? getComputedStyle(filled) : null;
    return {
      banned: gaps
        .flatMap((s) => [s.color, s.backgroundColor, s.borderTopColor])
        .filter((value) => banned.includes(value)).length,
      filledBorder: style?.borderTopColor === colourOf("--brand-edge"),
      filledGround: style?.backgroundColor === colourOf("--brand-soft"),
    };
  });
  expect(found).toEqual({ banned: 0, filledBorder: true, filledGround: true });
  // Only the saving sign's short fade may run; then nothing moves.
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
}

async function afterReload(page: Page): Promise<void> {
  await page.reload();
  await showQuestions(page);
  await expect(gap(page, 1)).toHaveValue("The middle.");
  await expect(gap(page, 2)).toHaveValue("very far side kerb");
  await expect(gap(page, 5)).toHaveValue("engines");
  await square(page, 4).click();
  await expect(gap(page, 4)).toBeFocused();
  await inViewAboveTheStrip(page, gap(page, 4));
  await expect(square(page, 4)).toHaveAttribute("aria-current", "true");
}

/** No sideways scroll and 44 px targets and gaps, in light and dark, at every width. */
async function fits(page: Page): Promise<void> {
  for (const look of LOOKS) {
    await page.setViewportSize({ width: look.width, height: 800 });
    await expect
      .poll(
        () =>
          page.evaluate((theme) => {
            document.documentElement.dataset["theme"] = theme;
            const targets = document.querySelectorAll(
              "header button, footer button, main button, main input[type=text]",
            );
            const small = [...targets]
              .map((one) => one.getBoundingClientRect())
              .filter((box) => box.width > 0 && (box.height < 43.5 || box.width < 43.5));
            return {
              sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
              small: small.length,
            };
          }, look.theme),
        { message: `${look.theme} at ${String(look.width)} px` },
      )
      .toEqual({ sideways: false, small: 0 });
  }
}

/** After submitting: the answer over the word limit is wrong and says why. */
async function submitAndSee(page: Page): Promise<void> {
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  const submit = page.getByRole("dialog", { name: "Submit your answers?" });
  await expect(submit).toContainText("2 of 5 questions are unanswered: 3, 4.");
  await submit.getByRole("button", { name: "Submit" }).click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
  await expect(page.getByLabel("2 of 5 correct")).toBeVisible();
  const list = page.getByRole("region", { name: "Your answers" });
  await expect(list.getByText("Correct", { exact: true })).toHaveCount(2);
  await expect(list.getByText("Too many words: the answer allows two words.")).toHaveCount(1);
}

test("a Student types into the gaps of a sentence and a summary", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const size = page.viewportSize();
  await confirmedStudent(page, request);
  const testId = await publishedTest(browser, baseURL);
  await started(page, testId);
  await typeAnswers(page);
  await violetGaps(page);
  await afterReload(page);
  await fits(page);
  if (size !== null) await page.setViewportSize(size);
  await submitAndSee(page);
});
