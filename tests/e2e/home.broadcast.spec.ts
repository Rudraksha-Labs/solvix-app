import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./support/admin";
import { givePremium, giveTrial } from "./support/premium";

// Ticket 33 (stories 32 to 41, 275, 276 and 279; prototype: Home, empty, Basic, Plus, on a Trial
// and with a test left running): a new Student is invited to a first Express Mock; after one,
// Home says hello with the Goal, the Reading tile shows the score with the Band Score
// locked, and a tile opens the Tests filtered to its Module. A Plus Student sees the Tier's end
// and the test left running first. Every width fits in light and dark; with less motion nothing
// moves. Publishing tells every Student, so this runs with the other broadcast journeys.

test.describe.configure({ timeout: 180_000 });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

const choice = (number: number) => ({
  number,
  prompt: `Where do the lanterns hang in line ${String(number)}?`,
  options: [
    { id: "A", text: "Over the river" },
    { id: "B", text: "Along the old bridge" },
    { id: "C", text: "In the temple yard" },
  ],
  answers: ["B"],
});

function zipOf(kind: "express" | "module", title: string): Buffer {
  const passage = (from: number, count: number) => ({
    title: "Lantern evenings",
    paragraphs: [{ letter: "A", text: "Lanterns hang along the old bridge every evening." }],
    groups: [
      {
        type: "multiple_choice",
        instruction: "Choose the correct letter, A, B or C.",
        questions: Array.from({ length: count }, (_, at) => choice(from + at)),
      },
    ],
  });
  const passages =
    kind === "express" ? [passage(1, 3)] : [passage(1, 13), passage(14, 13), passage(27, 14)];
  const json = {
    ...{ format: 2, module: "reading", kind, title },
    ...{ minutes: kind === "express" ? 5 : 60, reading: { passages } },
  };
  const bytes = new TextEncoder().encode(JSON.stringify(json));
  return Buffer.from(zipFiles([{ name: `lanterns-${kind}/test.json`, bytes }]));
}

/** An Admin imports and publishes a Reading Test of this kind; its id. */
async function published(
  browser: Browser,
  baseURL: string | undefined,
  kind: "express" | "module",
): Promise<string> {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  const title = `Lanterns ${kind === "express" ? "short" : "long"} ${String(randomInt(1e9))}`;
  await importAndOpenTest(page, `${kind}.zip`, zipOf(kind, title));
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

/** Start a Test from its start page and land in the running test. */
async function start(page: Page, testId: string, minutes: number): Promise<void> {
  await page.goto(`/tests/${testId}`);
  await page.getByRole("button", { name: `Start the ${String(minutes)}-minute timer` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
}

/** Take the Express Test with question 1 right, and submit it. */
async function takeExpress(page: Page, testId: string): Promise<void> {
  await start(page, testId, 5);
  if ((page.viewportSize()?.width ?? 1440) < 760)
    await page.getByRole("tab", { name: "Questions", exact: true }).click();
  await page
    .getByRole("radiogroup", { name: "lanterns hang in line 1" })
    .getByText("Along the old bridge")
    .click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  await page
    .getByRole("dialog", { name: "Submit your answers?" })
    .getByRole("button", { name: "Submit" })
    .click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
}

async function setTarget(page: Page): Promise<void> {
  await page.goto("/settings/goal");
  await page.getByLabel("Target Band Score").selectOption("7.0");
  const next = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await page.getByLabel("Exam date").fill(next);
  await page.getByRole("button", { name: "Save my goal" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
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

const tile = (page: Page, module: string) =>
  page.getByRole("link", { name: `${module}: open its Tests` });

test("a new Basic Student is invited to a first mock, then sees their score and the way on", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const size = page.viewportSize();
  const express = await published(browser, baseURL, "express");
  await confirmedStudent(page, request);
  const main = page.getByRole("main");
  await expect(
    main.getByRole("region", { name: /minutes\. .*See where you stand\./ }),
  ).toBeVisible();
  await expect(main.getByRole("link", { name: "Take my first Express Mock" })).toHaveAttribute(
    "href",
    /^\/tests\/[0-9a-f-]{36}$/,
  );
  await expect(tile(page, "Reading")).toContainText("Not tried yet");
  await expect(main.getByRole("region", { name: "What Plus adds" })).toBeVisible();
  await expect(
    main.getByRole("region", { name: "Missions, streak and badges" }).getByText("Coming soon"),
  ).toBeVisible();
  await expect(page.getByText("A product of")).toBeVisible();

  await takeExpress(page, express);
  await setTarget(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Hello, Sita", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Your goal: band 7\.0/ })).toBeVisible();
  await expect(main.getByRole("link", { name: /Today's pick/ })).toBeVisible();
  const reading = tile(page, "Reading");
  await expect(reading).toContainText("1 of 3");
  await expect(reading).toContainText("Last Express Mock");
  await expect(reading).toContainText(/Band Score with .+/);
  await fits(page);
  if (size !== null) await page.setViewportSize(size);

  await reading.click();
  await expect(page).toHaveURL(/\/tests\?module=reading$/);
});

test("a Plus Student sees the Tier only in the top bar, and the test left running first", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const mock = await published(browser, baseURL, "module");
  const email = await confirmedStudent(page, request);
  await givePremium(email, 1, 30);
  await start(page, mock, 60);
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.getByText(/^until \d{1,2} \w{3} \d{4}$/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Your Tier: Plus\. See Tiers$/ })).toBeVisible();
  await expect(main.getByRole("region", { name: "What Plus adds" })).toHaveCount(0);
  const running = main.getByRole("region", { name: /^Lanterns long/ });
  await expect(running).toContainText("Left running");
  await expect(running.getByRole("link", { name: "Continue the test" })).toHaveAttribute(
    "href",
    /^\/attempts\/[0-9a-f-]{36}$/,
  );
  await expect(main.locator("[data-lit]").first()).toBeVisible();
  await fits(page);
});

test("during a Trial Home shows it, and with less motion nothing moves", async ({
  page,
  request,
}) => {
  const email = await confirmedStudent(page, request);
  await giveTrial(email, 1, 3);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.getByRole("region", { name: /days of .+ left/ })).toBeVisible();
  await expect(main.getByRole("region", { name: /^What .+ adds$/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
