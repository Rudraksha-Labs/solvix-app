import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { asVisitor, codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./support/admin";
import { givePremium } from "./support/premium";

// Ticket 36 (stories 141 to 149; prototype: Progress): a new Student is invited to set a Goal and
// take a first test, and sets the Goal on Progress; on Basic, their Express Mock scores are
// charted with the band charts locked; the filters are the page's address, an empty chart offers
// to clear them, and an unknown filter is "not found"; on Plus, a Module Mock puts a point on the
// line chart, called an estimate, with its words on focus and a table view. Nothing moves with
// less motion, and the page fits every width in light and dark. Publishing tells every Student,
// so this runs with the other broadcast journeys.

test.describe.configure({ timeout: 240_000 });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

const choice = (number: number) => ({
  number,
  prompt: `Which road leads to the quay in line ${String(number)}?`,
  options: [
    { id: "A", text: "The hill road" },
    { id: "B", text: "The quay road" },
    { id: "C", text: "The mill road" },
  ],
  answers: ["B"],
});

function testZip(title: string, kind: "express" | "module"): Buffer {
  const numbers = kind === "express" ? [[1, 2, 3]] : [range(1, 13), range(14, 26), range(27, 40)];
  const passages = numbers.map((list, index) => ({
    title: `Quay mornings ${String(index + 1)}`,
    paragraphs: [{ letter: "A", text: "The boats leave from the end of the quay road." }],
    groups: [
      {
        type: "multiple_choice",
        instruction: "Choose the correct letter, A, B or C.",
        questions: list.map(choice),
      },
    ],
  }));
  const minutes = kind === "express" ? 5 : 60;
  const json = { format: 2, module: "reading", kind, title, minutes, reading: { passages } };
  const bytes = new TextEncoder().encode(JSON.stringify(json));
  return Buffer.from(zipFiles([{ name: `quay-${kind}/test.json`, bytes }]));
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index);
}

/** An Admin imports and publishes a Reading Test; its id. */
async function published(
  browser: Browser,
  baseURL: string | undefined,
  title: string,
  kind: "express" | "module",
): Promise<string> {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  await importAndOpenTest(page, `${kind}.zip`, testZip(title, kind));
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

async function confirmedStudent(page: Page, request: APIRequestContext): Promise<string> {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  return email;
}

/** Take a Test with question 1 right and the rest unanswered, and submit it. */
async function take(page: Page, testId: string): Promise<void> {
  await page.goto(`/tests/${testId}`);
  await page.getByRole("button", { name: /^(Start the \d+-minute timer|Take it again)$/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
  if ((page.viewportSize()?.width ?? 1440) < 760)
    await page.getByRole("tab", { name: "Questions", exact: true }).click();
  await page
    .getByRole("radiogroup", { name: /quay in line 1\?/ })
    .getByText("The quay road")
    .click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  await page
    .getByRole("dialog", { name: "Submit your answers?" })
    .getByRole("button", { name: "Submit" })
    .click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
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
            const boxes = [...document.querySelectorAll("main a, main button, main select")].map(
              (one) => one.getBoundingClientRect(),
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
  if (size !== null) await page.setViewportSize(size);
}

const main = (page: Page) => page.getByRole("main");
const card = (page: Page, name: string | RegExp) => main(page).getByRole("region", { name });

/** The empty page: set a Goal here, and the first Express Mock to take. */
async function invitedAndGoalSet(page: Page): Promise<void> {
  await page.goto("/progress");
  await expect(main(page).getByText(/It fills in as you take tests/)).toBeVisible();
  const first = card(page, "One short test starts the line");
  await expect(first.getByRole("link", { name: /Take my first Express Mock/ })).toHaveAttribute(
    "href",
    /^\/tests\/[0-9a-f-]{36}$/,
  );
  await fits(page);
  const goal = card(page, "Set your goal");
  await goal.getByLabel("Target Band Score").selectOption("7.0");
  const exam = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await goal.getByLabel("Exam date").fill(exam);
  await goal.getByRole("button", { name: "Save my goal" }).click();
  await expect(card(page, /^Band 7\.0 by /)).toBeVisible();
  await expect(card(page, /^Band 7\.0 by /)).toContainText(/(59|60) days to your exam/);
}

test("a new Student sets a Goal; on Basic the Express Mock scores are charted and the filters are the address", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const title = `Quay mornings ${String(randomInt(1e9))}`;
  const testId = await published(browser, baseURL, title, "express");
  await confirmedStudent(page, request);
  await invitedAndGoalSet(page);
  await take(page, testId);
  await take(page, testId);

  await page.goto("/progress");
  const scores = card(page, "Express Mock scores");
  await expect(scores.getByRole("img", { name: /^Reading, .+: 1 of 3$/ })).toHaveCount(2);
  await expect(scores).toContainText("2 scored Express Mocks: from 1 of 3");
  await expect(card(page, "Totals")).toContainText("Express Mocks done");
  await expect(card(page, "With Plus, this page also shows")).toBeVisible();
  await expect(main(page).getByText(/\d\.\d \(estimate\)/)).toHaveCount(0);
  await fits(page);

  await main(page)
    .getByRole("navigation", { name: "Module" })
    .getByRole("link", { name: "Listening" })
    .click();
  await expect(page).toHaveURL(/\/progress\?module=listening$/);
  await expect(main(page).getByText("No Express Mocks in Listening yet.")).toBeVisible();
  await card(page, "Express Mock scores").getByRole("link", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/progress$/);

  await page.goto("/progress?period=90");
  await expect(page.getByRole("heading", { name: "This piece is missing" })).toBeVisible();

  const context = await browser.newContext(withBase(baseURL));
  const other = await context.newPage();
  await asVisitor(other);
  await confirmedStudent(other, request);
  await other.goto("/progress");
  await expect(other.getByRole("region", { name: "One short test starts the line" })).toBeVisible();
  await expect(other.getByText(title)).toHaveCount(0);
  await context.close();
});

test("on Plus a Module Mock puts a point on the line chart, called an estimate, with a table view", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const title = `Quay hours ${String(randomInt(1e9))}`;
  const testId = await published(browser, baseURL, title, "module");
  const email = await confirmedStudent(page, request);
  await givePremium(email, 1, 30);
  await take(page, testId);

  await page.goto("/progress");
  await expect(main(page).getByText(/Every Band Score on this page is an estimate/)).toHaveCount(1);
  await expect(card(page, "Where you stand")).toContainText("Speaking");
  const bands = card(page, "Bands over time");
  const point = bands.getByRole("img", { name: /^Reading: Quay hours \d+, .+ \(estimate\)$/ });
  await point.focus();
  await expect(bands.getByRole("status")).toContainText(title);
  await bands.getByRole("button", { name: "Show as a table" }).click();
  await expect(bands.getByRole("table")).toContainText(title);
  await expect(card(page, "Question Types, weakest first")).toContainText("1 of 40");
  await fits(page);

  await main(page).getByLabel("Kind of mock").selectOption("express");
  await expect(page).toHaveURL(/\/progress\?kind=express$/);
  await expect(
    main(page).getByText(/An Express Mock gives a score, not a Band Score/),
  ).toBeVisible();
  await expect(main(page).getByText(/Showing: Express Mocks\./)).toBeVisible();
});

test("with less motion nothing moves on the Progress page", async ({ page, request }) => {
  await confirmedStudent(page, request);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/progress");
  await expect(page.getByRole("heading", { name: "Progress", level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
