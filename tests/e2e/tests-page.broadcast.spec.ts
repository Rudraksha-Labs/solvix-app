import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./support/admin";
import { giveTrial } from "./support/premium";
import { readingCard } from "./support/tests-page";

// Ticket 24 (stories 56, 60 to 69; prototype: Tests, under All and under one Module): a Student
// opens Tests, filters by Module (kept in the address and on going back), sees new Tests marked
// "New" until opened (decision 184) and Module Mocks locked on Basic with a way to the Tiers, takes a Test and sees it
// "Taken" with its last score, finding it by "Show all" and a search (decision 186). During a Trial the Module Mocks open. Every
// width fits in light and dark; with less motion nothing moves. Publishing tells every Student,
// so this runs with the other broadcast journeys.

test.describe.configure({ timeout: 180_000 });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

const choice = (number: number) => ({
  number,
  prompt: `What does paragraph ${String(number)} say?`,
  options: [
    { id: "A", text: "Markets close early" },
    { id: "B", text: "Markets open after dark" },
    { id: "C", text: "Markets sell only clothes" },
  ],
  answers: ["B"],
});

function passage(from: number, count: number) {
  return {
    title: "After dark",
    paragraphs: [
      { letter: "A", text: "Night markets open after dark in many towns." },
      { letter: "B", text: "Most stalls sell food, and some sell clothes." },
    ],
    groups: [
      {
        type: "multiple_choice",
        instruction: "Choose the correct letter, A, B or C.",
        questions: Array.from({ length: count }, (_, at) => choice(from + at)),
      },
    ],
  };
}

function zipOf(kind: "express" | "module", title: string): Buffer {
  const passages =
    kind === "express" ? [passage(1, 3)] : [passage(1, 13), passage(14, 13), passage(27, 14)];
  const test = {
    format: 2,
    module: "reading",
    kind,
    title,
    minutes: kind === "express" ? 5 : 60,
    reading: { passages },
  };
  const bytes = new TextEncoder().encode(JSON.stringify(test));
  return Buffer.from(zipFiles([{ name: `tests-page-${kind}/test.json`, bytes }]));
}

type Published = { readonly id: string; readonly title: string };

/** An Admin imports and publishes a Reading Test of this kind. */
async function published(
  browser: Browser,
  baseURL: string | undefined,
  kind: "express" | "module",
): Promise<Published> {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  const title = `Tea gardens ${kind === "express" ? "short" : "long"} ${String(randomInt(1e9))}`;
  await importAndOpenTest(page, `${kind}.zip`, zipOf(kind, title));
  const id = /\/admin\/tests\/([0-9a-f-]{36})/.exec(page.url())?.[1] ?? "";
  await page.getByRole("main").getByRole("button", { name: "Publish", exact: true }).click();
  await page
    .getByRole("dialog", { name: /^Publish “/ })
    .getByRole("button", { name: "Publish" })
    .click();
  await expect(page.getByText("Students can take this Test.")).toBeVisible();
  await context.close();
  return { id, title };
}

async function confirmedStudent(page: Page, request: APIRequestContext): Promise<string> {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  return email;
}

const filters = (page: Page) => page.getByRole("navigation", { name: "Show Tests for" });
/** Take the Express Test: question 1 right, then submit, and land on its Result. */
async function takeExpress(page: Page, testId: string): Promise<void> {
  await page.goto(`/tests/${testId}`);
  await page.getByRole("button", { name: "Start the 5-minute timer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
  if ((page.viewportSize()?.width ?? 1440) < 760)
    await page.getByRole("tab", { name: "Questions", exact: true }).click();
  await page
    .getByRole("radiogroup", { name: "paragraph 1 say" })
    .getByText("Markets open after dark")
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

/** Opened, not taken: no longer "New" and not "Taken" (decision 184). */
async function openedNotNew(page: Page, title: string): Promise<void> {
  const opened = await readingCard(page, "Express Mocks", title);
  await expect(opened).not.toContainText("New");
  await expect(opened).not.toContainText("Taken");
}

/** Under All: the filters, each Module's section, and Speaking and the Full Mock to come. */
async function seeAll(page: Page): Promise<void> {
  await page.goto("/tests");
  await expect(page.getByRole("heading", { name: "Tests", level: 1 })).toBeVisible();
  await expect(filters(page).getByRole("link", { name: "All" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const reading = page.getByRole("region", { name: "Reading" });
  await expect(reading.getByRole("region", { name: /Express Mocks/ })).toBeVisible();
  await expect(reading.getByRole("region", { name: /Module Mocks/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Speaking" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Full Mock" })).toBeVisible();
}

test("a Basic Student filters by Module, sees New and locked Tests, and a Test taken", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const size = page.viewportSize();
  await confirmedStudent(page, request);
  const express = await published(browser, baseURL, "express");
  const mock = await published(browser, baseURL, "module");
  await seeAll(page);

  await filters(page).getByRole("link", { name: "Reading" }).click();
  await expect(page).toHaveURL(/\/tests\?module=reading$/);
  const locked = await readingCard(
    page,
    "Module Mocks",
    mock.title,
    `${mock.title}, Module Mock, locked`,
  );
  await expect(locked).toHaveAttribute("href", "/tiers");
  await expect(locked).toContainText(/With .+/);
  await page.goto("/tests?module=reading");

  const fresh = await readingCard(page, "Express Mocks", express.title);
  await expect(fresh).toContainText("New");
  await fresh.click();
  await page.waitForURL(
    (url) => url.pathname === `/tests/${express.id}` && url.search === "?from=reading",
  );
  await expect(page.getByRole("heading", { name: express.title, level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "All Tests" }).click();
  await expect(page).toHaveURL(/\/tests\?module=reading$/);
  await openedNotNew(page, express.title);

  await takeExpress(page, express.id);
  await page.goto("/tests?module=reading");
  await expect(await readingCard(page, "Express Mocks", express.title)).toContainText(
    /Taken.*Last score 1 of 3/,
  );
  await page.goto("/tests?module=reading");
  await fits(page);
  if (size !== null) await page.setViewportSize(size);
});

test("during a Trial the Module Mocks open; with less motion nothing moves", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const email = await confirmedStudent(page, request);
  await giveTrial(email, 1, 3);
  const mock = await published(browser, baseURL, "module");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/tests?module=reading");
  const open = await readingCard(page, "Module Mocks", mock.title);
  await expect(open).toHaveAttribute("href", `/tests/${mock.id}?from=reading`);
  await expect(open).toContainText("New");
  await expect(open).toContainText("60 min");
  await expect(open).toContainText("40 questions");
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
