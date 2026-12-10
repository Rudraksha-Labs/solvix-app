import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./support/admin";
import { givePremium } from "./support/premium";

// Ticket 20 (stories 83, 84, 86 to 91, 95 and 272; prototype: Reading test): a Student on Plus
// takes a Reading Module Mock of three passages and 40 questions on the Reading screen: passage
// and questions side by side on a computer and one tap apart on a phone, highlights and flags
// that survive a reload, the numbered strip, True / False / Not Given, violet answers with no
// green or red, nothing moving, and every width fitting. Publishing tells every Student, so this
// runs with the other broadcast journeys.

test.describe.configure({ timeout: 180_000 });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

const PARAGRAPH = "Night markets open after dark in many towns across the region.";

function passage(index: number, from: number, count: number) {
  const numbers = Array.from({ length: count }, (_, at) => from + at);
  const [first = from, ...rest] = numbers;
  return {
    title: `Passage title ${String(index + 1)}`,
    paragraphs: Array.from({ length: 8 }, (_, at) => ({
      letter: String.fromCharCode(65 + at),
      text: `${PARAGRAPH} Paragraph ${String(at + 1)} goes on to say more about the stalls, the lights and the people who come to buy and sell after the day's work is done.`,
    })),
    groups: [
      {
        type: "true_false_not_given",
        instruction: "Do the following statements agree with the information in the passage?",
        questions: [{ number: first, prompt: `Statement ${String(first)}.`, answers: ["FALSE"] }],
      },
      {
        type: "multiple_choice",
        instruction: "Choose the correct letter, A, B or C.",
        questions: rest.map((number) => ({
          number,
          prompt: `Question ${String(number)} about the markets?`,
          options: [
            { id: "A", text: "They close early" },
            { id: "B", text: "They open after dark" },
            { id: "C", text: "They sell only clothes" },
          ],
          answers: ["B"],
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
  return Buffer.from(zipFiles([{ name: "markets-module/test.json", bytes }]));
}

async function publishedModuleTest(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  await importAndOpenTest(
    page,
    "markets.zip",
    moduleZip(`Markets in full ${String(randomInt(1e9))}`),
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

async function plusStudent(page: Page, request: APIRequestContext): Promise<void> {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  await givePremium(email, 1, 30);
}

async function started(page: Page, testId: string): Promise<void> {
  await page.goto(`/tests/${testId}`);
  await page.getByRole("button", { name: "Start the 60-minute timer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
}

const isPhone = (page: Page): boolean => (page.viewportSize()?.width ?? 1440) < 760;
const pane = (page: Page, name: "Passage" | "Questions") =>
  page.getByRole("region", { name, exact: true });
const square = (page: Page, number: number) => page.locator(`[data-square="${String(number)}"]`);

async function showPane(page: Page, name: "Passage" | "Questions"): Promise<void> {
  if (isPhone(page)) await page.getByRole("tab", { name, exact: true }).click();
}

/** Select some words of the first paragraph, then let the pointer go. */
async function highlightWords(page: Page): Promise<void> {
  await page.evaluate((words) => {
    const span = document.querySelector('[data-paragraph="0"]');
    const text = span?.firstChild;
    if (!text) throw new Error("no paragraph");
    const range = document.createRange();
    range.setStart(text, 6);
    range.setEnd(text, 6 + words.length);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
  }, "markets");
  await pane(page, "Passage").dispatchEvent("pointerup");
}

/** Both panes on a computer; one at a time on a phone, each keeping its scroll place. */
async function panes(page: Page): Promise<void> {
  if (!isPhone(page)) {
    await expect(pane(page, "Passage")).toBeVisible();
    await expect(pane(page, "Questions")).toBeVisible();
    await expect(page.getByRole("tab", { name: "Questions", exact: true })).toBeHidden();
    return;
  }
  await expect(pane(page, "Questions")).toBeHidden();
  await pane(page, "Passage").evaluate((element) => {
    element.scrollTop = 300;
  });
  await showPane(page, "Questions");
  await expect(pane(page, "Passage")).toBeHidden();
  await expect(pane(page, "Questions")).toBeVisible();
  await showPane(page, "Passage");
  expect(await pane(page, "Passage").evaluate((element) => element.scrollTop)).toBe(300);
}

/** Answer the True / False / Not Given question, flag question 3 and highlight a word. */
async function answerFlagAndHighlight(page: Page): Promise<void> {
  await expect(page.getByRole("button", { name: /size|larger|smaller/i })).toHaveCount(0);
  await page.getByRole("button", { name: "Highlight", exact: true }).click();
  await highlightWords(page);
  await expect(pane(page, "Passage").locator("mark")).toHaveText("markets");
  await page.getByRole("button", { name: "Highlight", exact: true }).click();
  await showPane(page, "Questions");
  await page
    .getByRole("radiogroup", { name: /Statement 1\./ })
    .getByText("Not given")
    .click();
  await expect(square(page, 1)).toHaveAccessibleName("Question 1, answered");
  await page.getByRole("button", { name: "Flag question 3 to come back to" }).click();
  await expect(square(page, 3)).toHaveAccessibleName("Question 3, not answered, flagged");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
}

/** After a reload the answer, the flag and the highlight are all still there. */
async function afterReload(page: Page): Promise<void> {
  await page.reload();
  await expect(pane(page, "Passage").locator("mark")).toHaveText("markets");
  await expect(square(page, 1)).toHaveAccessibleName("Question 1, answered");
  await expect(square(page, 3)).toHaveAccessibleName("Question 3, not answered, flagged");
  await showPane(page, "Questions");
  await expect(
    page
      .getByRole("radiogroup", { name: /Statement 1\./ })
      .getByRole("radio", { name: "Not given" }),
  ).toBeChecked();
}

/** The strip goes to a question in another passage. */
async function stripToPassageThree(page: Page): Promise<void> {
  await square(page, 30).click();
  await expect(page.getByRole("tab", { name: "Passage 3" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("radiogroup", { name: /Question 30 about/ })).toBeInViewport();
  await expect(square(page, 30)).toHaveAttribute("aria-current", "true");
  await page.getByRole("tab", { name: "Passage 1" }).click();
}

/**
 * No green or red on the answers, the strip, the flags, the tools, the timer or the saving sign
 * (decision 133; design system 2.5), an answered square in violet, and nothing moving. Reading's
 * own ink, on the paragraph letters and the Module glyph, shares its value with --bad and is the
 * design system's (10.10), so the check is on the parts the decision names.
 */
async function calmAndViolet(page: Page): Promise<void> {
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
    const answering = [
      "[role=radiogroup]",
      "nav[aria-label=Questions]",
      "button[aria-pressed]",
      "[role=status]",
      "[role=timer]",
      "[role=tablist]",
    ].join(", ");
    const used = [...document.querySelectorAll(answering)]
      .flatMap((part) => [part, ...part.querySelectorAll("*")])
      .flatMap((element) => {
        const style = getComputedStyle(element);
        return [style.color, style.backgroundColor, style.borderTopColor];
      });
    const square = document.querySelector("[data-answered]");
    return {
      bannedUsed: used.filter((value) => banned.includes(value)),
      squareIsBrand: square
        ? getComputedStyle(square).backgroundColor === colourOf("--brand")
        : false,
      moving: document.getAnimations().length,
    };
  });
  expect(found).toEqual({ bannedUsed: [], squareIsBrand: true, moving: 0 });
}

/** No sideways scroll and 44 px targets, in light and dark, at every width. */
async function fits(page: Page): Promise<void> {
  for (const look of LOOKS) {
    await page.setViewportSize({ width: look.width, height: 800 });
    await expect
      .poll(
        () =>
          page.evaluate((theme) => {
            document.documentElement.dataset["theme"] = theme;
            const targets = document.querySelectorAll("header button, footer button, main button");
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

test("a Student takes a Reading Module Mock on the Reading screen", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const size = page.viewportSize();
  await plusStudent(page, request);
  const testId = await publishedModuleTest(browser, baseURL);
  await started(page, testId);
  await expect(page.getByRole("navigation", { name: "Questions" }).getByRole("button")).toHaveCount(
    40,
  );
  await panes(page);
  await answerFlagAndHighlight(page);
  await afterReload(page);
  await stripToPassageThree(page);
  await page.waitForTimeout(1200);
  await expect(page.getByTestId("splash")).toHaveCount(0);
  await calmAndViolet(page);
  await fits(page);
  if (size !== null) await page.setViewportSize(size);
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("dialog", { name: "Submit your answers?" })).toContainText(
    "Still flagged: 3.",
  );
});
