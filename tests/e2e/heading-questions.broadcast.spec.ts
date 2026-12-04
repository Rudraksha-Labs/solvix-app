import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Locator, Page } from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./support/admin";

// Ticket 22 (stories 94 and 272; prototype: Reading test, matching headings): a Student chooses a
// heading for each paragraph from the list. A used heading is struck through with its paragraph,
// and choosing it again moves it. A chosen heading is violet, never green or red. A question shows
// its paragraph in the passage. The answers survive a reload; every width fits; after submitting
// each paragraph is marked. Publishing tells every Student, so this runs with the broadcast journeys.

test.describe.configure({ timeout: 150_000 });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

function bicycleZip(title: string): Buffer {
  const test = {
    format: 2,
    module: "reading",
    kind: "express",
    title,
    minutes: 5,
    reading: {
      passages: [
        {
          title: "The bicycle",
          paragraphs: [
            { letter: "A", text: "At first the bicycle was a toy for the wealthy few." },
            { letter: "B", text: "Cyclists asked their councils for smooth, even roads." },
            { letter: "C", text: "Workers could now live ten kilometres from the factory." },
          ],
          groups: [
            {
              type: "matching_headings",
              instruction:
                "Choose the correct heading for each paragraph from the list of headings.",
              headings: [
                { id: "i", text: "A short period of success" },
                { id: "ii", text: "Roads improved for a new kind of traveller" },
                { id: "iii", text: "From luxury to everyday transport" },
                { id: "iv", text: "The cost of building a bicycle" },
                { id: "v", text: "Homes move further from work" },
              ],
              questions: [
                { number: 1, prompt: "Paragraph A", answers: ["iii"], source: "A" },
                { number: 2, prompt: "Paragraph B", answers: ["ii"], source: "B" },
                { number: 3, prompt: "Paragraph C", answers: ["v"], source: "C" },
              ],
            },
          ],
        },
      ],
    },
  };
  const bytes = new TextEncoder().encode(JSON.stringify(test));
  return Buffer.from(zipFiles([{ name: "bicycle/test.json", bytes }]));
}

async function publishedTest(browser: Browser, baseURL: string | undefined): Promise<string> {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  await importAndOpenTest(page, "bicycle.zip", bicycleZip(`Bicycle ${String(randomInt(1e9))}`));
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
const menu = (page: Page, number: number): Locator =>
  page.locator(`select[aria-labelledby="q-${String(number)}-prompt"]`);
const square = (page: Page, number: number) => page.locator(`[data-square="${String(number)}"]`);
const heading = (page: Page, text: string): Locator =>
  page
    .getByRole("list", { name: "List of headings" })
    .getByRole("listitem")
    .filter({ hasText: text });

async function showQuestions(page: Page): Promise<void> {
  if (isPhone(page)) await page.getByRole("tab", { name: "Questions", exact: true }).click();
}

/** Choose, move and change headings; the list marks the used ones with their paragraph. */
async function chooseHeadings(page: Page): Promise<void> {
  await showQuestions(page);
  const group = page.getByRole("region", { name: "Questions 1 to 3: Matching Headings" });
  await expect(group.getByRole("list", { name: "List of headings" })).toBeVisible();
  await menu(page, 2).selectOption("iii");
  await expect(heading(page, "From luxury")).toContainText("Paragraph B");
  await menu(page, 1).selectOption("iii");
  await expect(page.getByText("Heading iii moved here from paragraph B.")).toBeVisible();
  await expect(menu(page, 2)).toHaveValue("");
  await expect(heading(page, "From luxury")).toContainText("Paragraph A");
  await menu(page, 2).selectOption("ii");
  await menu(page, 3).selectOption("i");
  await expect(square(page, 1)).toHaveAccessibleName("Question 1, answered");
  await expect(square(page, 3)).toHaveAccessibleName("Question 3, answered");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
}

/** A chosen heading is violet: no green, red or coral on the menus or list (decision 133). */
async function violetHeadings(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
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
    const parts = [...document.querySelectorAll("main select, main ul, main li")].map((one) =>
      getComputedStyle(one),
    );
    const chosen = document.querySelector("main select[data-has]");
    const style = chosen ? getComputedStyle(chosen) : null;
    return {
      banned: parts
        .flatMap((s) => [s.color, s.backgroundColor, s.borderTopColor])
        .filter((value) => banned.includes(value)).length,
      chosenBorder: style?.borderTopColor === colourOf("--brand-edge"),
      chosenGround: style?.backgroundColor === colourOf("--brand-soft"),
    };
  });
  expect(found).toEqual({ banned: 0, chosenBorder: true, chosenGround: true });
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
}

/** A question shows its paragraph in the passage, in view and focused. */
async function findParagraph(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Show paragraph C in the passage" }).click();
  const paragraph = page.locator("p", { hasText: "Workers could now live" });
  await expect(paragraph).toBeInViewport();
  await expect(paragraph).toBeFocused();
  await expect(paragraph).toHaveAttribute("data-found", "");
}

async function afterReload(page: Page): Promise<void> {
  await page.reload();
  await showQuestions(page);
  await expect(menu(page, 1)).toHaveValue("iii");
  await expect(menu(page, 2)).toHaveValue("ii");
  await expect(menu(page, 3)).toHaveValue("i");
  await expect(heading(page, "A short period")).toContainText("Paragraph C");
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
            const targets = document.querySelectorAll(
              "header button, footer button, main button, main select",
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

async function submitAndSee(page: Page): Promise<void> {
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  const submit = page.getByRole("dialog", { name: "Submit your answers?" });
  await expect(submit).toContainText("All 3 questions are answered.");
  await submit.getByRole("button", { name: "Submit" }).click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
  await expect(page.getByLabel("2 of 3 correct")).toBeVisible();
}

test("a Student matches a heading to each paragraph", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const size = page.viewportSize();
  await confirmedStudent(page, request);
  const testId = await publishedTest(browser, baseURL);
  await started(page, testId);
  await chooseHeadings(page);
  await violetHeadings(page);
  await findParagraph(page);
  await afterReload(page);
  await fits(page);
  if (size !== null) await page.setViewportSize(size);
  await submitAndSee(page);
});
