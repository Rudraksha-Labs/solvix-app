import { randomInt } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./support/admin";
import { openNotificationsPage } from "./support/notifications";
import { givePremium } from "./support/premium";

// Ticket 32 (stories 247 to 252; prototype: Admin, AI Marking): every Writing answer is marked
// twice; a Writing band far from the Student's Reading band is marked a third time and flagged.
// The Student sees the band at once, "Checked twice". An Admin opens the flagged Marking on the
// AI Marking page, changes the band with a reason, and the Student is told: a notification with
// the reason, and the Result shows the new band and why. The local stand-in for the AI Provider
// (AI_STAND_IN=on) marks every answer the same way. Publishing tells every Student, so this runs
// with the other broadcast journeys.

test.describe.configure({ timeout: 240_000 });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);
const EXAMPLES = path.resolve(import.meta.dirname, "../../../docs/solvix-test-format/examples");

const TASK_1_ANSWER =
  "The chart compares how many households in three districts used buses, cars and bicycles in 2010 and 2020. Overall, car use rose in every district, while bus travel fell sharply in the north.";
const TASK_2_ANSWER =
  "Some people believe young adults should leave home early. In my opinion, living alone teaches them to manage money and time. However, staying with parents can help them save for the future.";
const WRITING_EXAMPLE = "writing-module-academic-writing-1";
const REASON = "Read again by hand: the ideas are fully developed for this task.";

/** An example Test folder as a zip, with a title of its own so each run makes a new Test. */
function exampleZip(name: string, title: string): Buffer {
  const folder = path.join(EXAMPLES, name);
  const files = readdirSync(folder).map((file) => {
    const bytes = new Uint8Array(readFileSync(path.join(folder, file)));
    if (file !== "test.json") return { name: `${name}/${file}`, bytes };
    const test: unknown = JSON.parse(new TextDecoder().decode(bytes));
    const renamed = JSON.stringify({ ...Object(test), title });
    return { name: `${name}/${file}`, bytes: new TextEncoder().encode(renamed) };
  });
  return Buffer.from(zipFiles(files));
}

/** A Reading Module Mock of the journey's own: 40 questions, each with one right option. */
function readingZip(title: string): Buffer {
  const passage = (index: number, from: number, count: number) => ({
    title: `Passage title ${String(index + 1)}`,
    paragraphs: ["A", "B", "C"].map((letter) => ({
      letter,
      text: `Night markets open after dark in many towns. Paragraph ${letter} says more about the stalls.`,
    })),
    groups: [
      {
        type: "multiple_choice",
        instruction: "Choose the correct letter, A, B or C.",
        questions: Array.from({ length: count }, (_, at) => ({
          number: from + at,
          prompt: `Question ${String(from + at)} about the markets?`,
          options: [
            { id: "A", text: "They close early" },
            { id: "B", text: "They open after dark" },
            { id: "C", text: "They sell only clothes" },
          ],
          answers: ["B"],
          explanation: "Paragraph B says the stalls open once the sun has set.",
          source: "B",
        })),
      },
    ],
  });
  const test = {
    ...{ format: 2, module: "reading", kind: "module", title, minutes: 60 },
    reading: { passages: [passage(0, 1, 13), passage(1, 14, 13), passage(2, 27, 14)] },
  };
  const bytes = new TextEncoder().encode(JSON.stringify(test));
  return Buffer.from(zipFiles([{ name: "ai-marking-reading/test.json", bytes }]));
}

async function publishedTest(
  browser: Browser,
  baseURL: string | undefined,
  zip: { readonly name: string; readonly buffer: Buffer },
): Promise<string> {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  await importAndOpenTest(page, zip.name, zip.buffer);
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

/** Marking needs an AI Provider in Settings; the local stand-in answers in its place. */
async function aiProviderSaved(browser: Browser, baseURL: string | undefined): Promise<void> {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  await page.goto("/admin/settings");
  await page.getByRole("button", { name: /^AI Provider/ }).click();
  await expect(page.getByText("How Marking is kept steady")).toBeVisible();
  if (await page.getByRole("button", { name: "Replace the API key" }).isHidden()) {
    await page.getByLabel("AI Provider", { exact: true }).selectOption("openai");
    await page.getByLabel("Model").fill("gpt-4o-2024-08-06");
    await page.getByLabel("Calls a minute, at most").fill("30");
    await page.getByLabel("New API key").fill(`sk-e2e-${String(Date.now())}-M4RK`);
    await page.getByRole("button", { name: "Save the AI Provider" }).click();
    await expect(
      page.locator("[role=status]").getByText("Saved. This is live now.").first(),
    ).toBeVisible();
  }
  await context.close();
}

async function submitted(page: Page): Promise<void> {
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  await page
    .getByRole("dialog", { name: "Submit your answers?" })
    .getByRole("button", { name: "Submit" })
    .click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
}

async function started(page: Page, testId: string): Promise<void> {
  await page.goto(`/tests/${testId}`);
  await page.getByRole("button", { name: /^Start the \d+-minute timer$/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
}

/** A Reading Module Mock handed in blank: a low Reading band to compare Writing with. */
async function lowReading(page: Page, browser: Browser, baseURL: string | undefined) {
  const testId = await publishedTest(browser, baseURL, {
    name: "reading.zip",
    buffer: readingZip(`Night markets ${String(randomInt(1e9))}`),
  });
  await started(page, testId);
  await submitted(page);
  await expect(page.getByLabel(/^Estimated Band Score/)).toBeVisible();
}

/** Both tasks written and handed in; the Result shows the band, checked twice. */
async function markedWriting(page: Page, testId: string): Promise<string> {
  await started(page, testId);
  await page.getByRole("textbox", { name: "Your answer to Task 1" }).fill(TASK_1_ANSWER);
  await page.getByRole("tab", { name: /^Task 2/ }).click();
  await page.getByRole("textbox", { name: "Your answer to Task 2" }).fill(TASK_2_ANSWER);
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await submitted(page);
  await expect(page.getByLabel(/^Estimated Writing band \d/)).toBeVisible({ timeout: 150_000 });
  await expect(
    page.getByRole("region", { name: "Task 1" }).getByText("Checked twice"),
  ).toBeVisible();
  return page.url();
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
            const targets = document.querySelectorAll("main button, main a[aria-label]");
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
  await page.setViewportSize({ width: 1440, height: 900 });
}

/** The Admin opens the flagged Marking of Task 1 and changes its band to 9.0, with a reason. */
async function bandChanged(browser: Browser, baseURL: string | undefined, title: string) {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  await page.goto("/admin/marking");
  await expect(page.getByRole("heading", { name: "AI Marking", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "AI Provider settings" })).toBeVisible();
  const open = page
    .getByRole("list", { name: "Flagged Markings to read" })
    .getByRole("button", { name: `, ${title}, Task 1` });
  await expect(open).toBeVisible();
  await fits(page);
  await open.click();
  const dialog = page.getByRole("dialog", { name: /: flagged Marking$/ });
  await expect(dialog.getByText(/Writing is far from the Student's other bands/)).toBeVisible();
  await dialog.getByRole("button", { name: "Change the band" }).click();
  await dialog.getByLabel("New task band").selectOption("9.0");
  await dialog.getByLabel("Why the band changes").fill(REASON);
  await dialog.getByRole("button", { name: "Change the band and tell the Student" }).click();
  await expect(page.getByText(/^Changed to 9\.0\. .+ was told\.$/)).toBeVisible();
  await expect(
    page
      .getByRole("list", { name: "Flagged Markings read" })
      .getByRole("button", { name: `, ${title}, Task 1` }),
  ).toBeVisible();
  await context.close();
}

test("an Admin changes a flagged Writing band, and the Student is told why", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  await aiProviderSaved(browser, baseURL);
  const email = await confirmedStudent(page, request);
  await givePremium(email, 1, 30);
  await lowReading(page, browser, baseURL);
  const title = `Academic Writing ${String(randomInt(1e9))}`;
  const testId = await publishedTest(browser, baseURL, {
    name: `${WRITING_EXAMPLE}.zip`,
    buffer: exampleZip(WRITING_EXAMPLE, title),
  });
  const result = await markedWriting(page, testId);
  await bandChanged(browser, baseURL, title);
  await openNotificationsPage(page);
  await expect(page.getByText("Your Writing band was changed").first()).toBeVisible();
  await expect(page.getByText(REASON).first()).toBeVisible();
  await page.goto(result);
  const first = page.getByRole("region", { name: "Task 1" });
  await expect(first.getByText(/changed the band from .+ to 9\.0/)).toBeVisible();
  await expect(first.getByText(REASON)).toBeVisible();
});
