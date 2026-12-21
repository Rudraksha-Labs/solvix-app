import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./support/admin";
import { silentMp3 } from "./support/audio";

// Ticket 25 (stories 97 to 108 and 272; prototype: Listening test): a Student takes a Listening
// Express Mock whose recording is a local audio file. The start page says a sound check comes
// first; the timer holds at the Test's length through the sound check; the recording and the
// timer start together; after it, the checking time, kept after a reload; a chosen answer is
// violet; every width fits; submitting shows the Result. A recording that cannot be loaded
// cancels the test and gives the allowance back. Publishing tells every Student, so this runs
// with the other broadcast journeys.

test.describe.configure({ timeout: 150_000 });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);
/** The local file store as the browser reaches it (sample.env, STORAGE_ENDPOINT and bucket). */
const STORE = "http://localhost:9100/solvix-files/**";

function libraryZip(title: string): Buffer {
  const test = {
    format: 2,
    module: "listening",
    kind: "express",
    title,
    listening: {
      recording: { audio: "visit.mp3" },
      parts: [
        {
          from: "0:00",
          to: "4:00",
          groups: [
            {
              type: "multiple_choice",
              instruction: "Choose the correct letter, A, B or C.",
              questions: [1, 2, 3].map((number) => ({
                number,
                prompt: `What does the librarian say in answer ${String(number)}?`,
                options: [
                  { id: "A", text: "Come back later" },
                  { id: "B", text: "Bring a card" },
                  { id: "C", text: "Ask at the desk" },
                ],
                answers: ["B"],
                source: "0:01",
              })),
            },
          ],
        },
      ],
    },
  };
  const bytes = new TextEncoder().encode(JSON.stringify(test));
  return Buffer.from(
    zipFiles([
      { name: "visit/test.json", bytes },
      { name: "visit/visit.mp3", bytes: new Uint8Array(silentMp3()) },
    ]),
  );
}

async function publishedTest(browser: Browser, baseURL: string | undefined): Promise<string> {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  await importAndOpenTest(page, "visit.zip", libraryZip(`Library visit ${String(randomInt(1e9))}`));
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

const player = (page: Page) => page.getByRole("region", { name: "The recording" });
/** The bar's timer shows the step: the part's time left, then the checking time (decision 247). */
const timer = (page: Page) => page.getByRole("timer");

/** The start page says what a Listening test is like; the confirmation says when the timer starts. */
async function started(page: Page, testId: string): Promise<void> {
  await page.goto(`/tests/${testId}`);
  await expect(
    page.getByText(
      "One recording, played once, then 30 seconds to check your answers. A sound check comes first.",
    ),
  ).toBeVisible();
  await expect(page.getByText("The recording cannot be paused, rewound or skipped.")).toBeVisible();
  await page.getByRole("button", { name: "Start the 5-minute timer" }).click();
  const ask = page.getByRole("dialog");
  await expect(ask).toContainText("starts with the recording, after a sound check");
  await ask.getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
}

/** Sound check, then the recording and the timer start together; then the checking time. */
async function listen(page: Page): Promise<void> {
  await expect(player(page).getByRole("heading", { level: 2 })).toHaveText(
    "Step 1 of 2: sound check",
  );
  await expect(timer(page)).toHaveAccessibleName("Time left in Part 1");
  await expect(timer(page)).toHaveText("Part 1 4:00");
  await player(page).getByRole("button", { name: "Play the test sound" }).click();
  await expect(player(page).getByRole("status")).toContainText("The test sound is playing.");
  await player(page).getByRole("button", { name: "I can hear it" }).click();
  // The notice before the start (decision 215): an Express Mock's words.
  const notice = player(page).getByRole("list");
  await expect(notice).toContainText("It keeps playing if you leave the page.");
  await expect(notice).toContainText(
    "After the recording you get 30 seconds to check your answers.",
  );
  await expect(notice).toContainText("The test ends by itself when the time is over.");
  await expect(timer(page)).toHaveAccessibleName("Time left in Part 1");
  await expect(timer(page)).toHaveText("Part 1 4:00");
  await player(page).getByRole("button", { name: "Start the recording" }).click();
  await expect(player(page).getByRole("heading", { level: 2 })).toHaveText(
    "The recording has finished",
    { timeout: 20_000 },
  );
  await expect(player(page)).toContainText("Half a minute is left to check your answers.");
  await expect(player(page)).toContainText(/The test submits itself in 0:\d\d\./);
  await expect(timer(page)).toHaveAccessibleName("Checking time left");
  await expect(timer(page)).toHaveText(/^Check 0:\d\d$/);
}

/** A chosen answer is violet, never green or red, and nothing moves (decision 133). */
async function answerInViolet(page: Page): Promise<void> {
  const questions = page.getByRole("region", { name: "Questions" });
  await questions.getByText("Bring a card").first().click();
  await expect(questions.getByRole("radio", { name: /Bring a card/ }).first()).toBeChecked();
  const square = page.locator('[data-square="1"]');
  await expect(square).toHaveAccessibleName("Question 1, answered");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  const colours = await page.evaluate(() => {
    const colourOf = (token: string): string => {
      const probe = document.createElement("i");
      probe.style.color = `var(${token})`;
      document.body.append(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    };
    const square = document.querySelector('[data-square="1"]');
    return {
      square: square === null ? "" : getComputedStyle(square).backgroundColor,
      brand: colourOf("--brand"),
    };
  });
  expect(colours.square).toBe(colours.brand);
  // The timer's last-minute pulse is its own (ticket 22); the answer adds no movement.
  const moving = () =>
    page.evaluate(
      () =>
        document
          .getAnimations()
          .filter(
            (one) =>
              !(one.effect instanceof KeyframeEffect) ||
              !(one.effect.target instanceof Element) ||
              one.effect.target.closest("[role=timer]") === null,
          ).length,
    );
  await expect.poll(moving).toBe(0);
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

async function submitAndSee(page: Page): Promise<void> {
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  const submit = page.getByRole("dialog", { name: "Submit your answers?" });
  await submit.getByRole("button", { name: "Submit" }).click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
  await expect(page.getByLabel("1 of 3 correct")).toBeVisible();
}

test("a Student takes a Listening Express Mock with a local audio file", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const size = page.viewportSize();
  await confirmedStudent(page, request);
  const testId = await publishedTest(browser, baseURL);
  // The Tests page shows a few Express Mocks; "Show all" has every one, in pages, with a search.
  // It is there only when the box has more than it shows (a fresh database may have only a few).
  await page.goto("/tests?module=listening");
  const box = page.getByRole("region", { name: /Express Mocks/ });
  await expect(box).toBeVisible();
  const showAll = box.getByRole("link", { name: "Show all: Listening Express Mocks" });
  if ((await showAll.count()) > 0) {
    await showAll.click();
    await page.getByRole("searchbox", { name: "Search by title" }).fill("Library visit");
  }
  await expect(page.getByRole("link", { name: /Library visit/ }).first()).toBeVisible();
  await started(page, testId);
  await listen(page);
  await page.reload();
  await expect(player(page).getByRole("heading", { level: 2 })).toHaveText(
    "The recording has finished",
  );
  await answerInViolet(page);
  await fits(page);
  if (size !== null) await page.setViewportSize(size);
  await submitAndSee(page);
});

test("a recording that cannot be loaded cancels the test and gives the allowance back", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  await confirmedStudent(page, request);
  const testId = await publishedTest(browser, baseURL);
  await page.goto(`/tests/${testId}`);
  const allowance = page.getByText(/^Uses 1 of this month's Express Mocks\./);
  const before = await allowance.textContent();
  await page.route(STORE, (route) => route.abort());
  await started(page, testId);
  const alert = page.getByRole("alert").filter({ hasText: "This recording cannot be played" });
  await expect(alert).toContainText("This recording cannot be played");
  await expect(alert).toContainText("it was not counted");
  await expect(page.getByRole("region", { name: "Questions" })).toHaveCount(0);
  await alert.getByRole("link", { name: "Back to Tests" }).click();
  await expect(page).toHaveURL(/\/tests$/);
  await page.goto(`/tests/${testId}`);
  await expect(allowance).toHaveText(before ?? "");
});
