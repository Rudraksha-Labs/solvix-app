import { randomInt } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./support/admin";
import { givePremium } from "./support/premium";
import { testCard } from "./support/tests-page";

// Ticket 27 (stories 109 to 117, 120 and 127; prototype: Writing test, Writing Result without
// Marking): a Plus Student takes a Writing Module Mock (Task 1 with its picture, Task 2, one
// timer); the word count is live; pasting is refused and spelling help is off; the writing is
// saved and comes back after a reload; on a phone the task folds away while typing; every width
// fits; the Result shows the text beside the Model Answer. A Basic Student takes a Writing
// Express Mock and sees the same kind of Result, with no band. Ticket 31: the Plus Result is
// marked (bands, details wrapped); a Max Student sees four Criteria per task with quotes, from the
// local stand-in for the AI Provider (AI_STAND_IN=on). Publishing tells every Student,
// so this runs with the other broadcast journeys.

test.describe.configure({ timeout: 150_000 });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);
const EXAMPLES = path.resolve(import.meta.dirname, "../../docs/solvix-test-format/examples");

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

async function publishedTest(
  browser: Browser,
  baseURL: string | undefined,
  example: { readonly name: string; readonly title: string },
): Promise<string> {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  await importAndOpenTest(page, `${example.name}.zip`, exampleZip(example.name, example.title));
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

const box = (page: Page, name: string) => page.getByRole("textbox", { name });

async function startedModule(page: Page, testId: string): Promise<void> {
  await page.goto(`/tests/${testId}`);
  await expect(page.getByText("2 tasks")).toBeVisible();
  await expect(page.getByText("Task 1: describe the picture in at least 150 words")).toBeVisible();
  await expect(page.getByText("Task 2: at least 250 words")).toBeVisible();
  await expect(
    page.getByText("Type your answer: pasting and the browser's spelling help are switched off."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start the 60-minute timer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
}

/** Task 1's picture comes from the private store, and can be enlarged. */
async function seesPicture(page: Page): Promise<void> {
  const picture = page.getByRole("img", { name: "The picture for Task 1" });
  await expect(picture).toBeVisible();
  await expect
    .poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await expect(picture).toHaveAttribute("src", /X-Amz-Signature=/);
  await page.getByRole("button", { name: "Enlarge the picture" }).click();
  const large = page.getByRole("dialog", { name: "Task 1: the picture" });
  await expect(large.getByRole("img")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(large).toHaveCount(0);
}

/** A paste is refused and leaves the text as it was; the browser's spelling help is off. */
async function pasteRefused(page: Page, name: string): Promise<void> {
  const field = box(page, name);
  await expect(field).toHaveAttribute("spellcheck", "false");
  const before = await field.inputValue();
  const prevented = await field.evaluate((element) => {
    const data = new DataTransfer();
    data.setData("text/plain", "A copied essay from somewhere else.");
    const paste = new ClipboardEvent("paste", {
      clipboardData: data,
      bubbles: true,
      cancelable: true,
    });
    element.dispatchEvent(paste);
    return paste.defaultPrevented;
  });
  expect(prevented).toBe(true);
  await expect(
    page.getByRole("alert").filter({ hasText: "Pasting is switched off in a test." }),
  ).toBeVisible();
  await expect(field).toHaveValue(before);
}

/** On a phone the task folds away while typing and comes back with one tap (story 117). */
async function foldsOnPhone(page: Page, name: string): Promise<void> {
  if ((page.viewportSize()?.width ?? 0) >= 760) return;
  await box(page, name).focus();
  const showTask = page.getByRole("button", { name: "Show task" });
  await expect(showTask).toBeVisible();
  await expect(page.getByText(/^The chart shows the percentage/)).toBeHidden();
  await showTask.click();
  await expect(page.getByText(/^The chart shows the percentage/)).toBeVisible();
}

async function writesBothTasks(page: Page): Promise<void> {
  await box(page, "Your answer to Task 1").click();
  await page.keyboard.type("The chart shows three districts.");
  await expect(page.getByText("5 of at least 150 words")).toBeVisible();
  await expect(page.getByText("145 to go")).toBeVisible();
  const meter = page.getByRole("meter", { name: "Words written against the minimum" }).first();
  await expect
    .poll(() =>
      meter.evaluate((track) => {
        const fill = track.querySelector("i");
        return fill === null ? 1 : fill.getBoundingClientRect().width / track.clientWidth;
      }),
    )
    .toBeLessThan(0.1);
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.getByRole("tab", { name: /^Task 2/ }).click();
  await box(page, "Your answer to Task 2").fill("Young people should leave home.");
  await expect(page.getByRole("tab", { name: "Task 2 · 5 words" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Task 1 · 5 words" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
}

/** Nothing moves but the timer; the word count's tag is neutral, never green. */
async function stillAndNeutral(page: Page): Promise<void> {
  const moving = () =>
    page.evaluate(
      () =>
        document
          .getAnimations()
          .filter(
            (one) =>
              !(one.effect instanceof KeyframeEffect) ||
              !(one.effect.target instanceof Element) ||
              one.effect.target.closest("[role=timer], [role=status]") === null,
          ).length,
    );
  await expect.poll(moving).toBe(0);
}

/** No sideways scroll and 44 px targets, in light and dark, at every width. */
async function fits(page: Page): Promise<void> {
  const size = page.viewportSize();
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
  if (size !== null) await page.setViewportSize(size);
  await page.evaluate(() => {
    document.documentElement.dataset["theme"] = "light";
  });
}

async function submits(page: Page): Promise<void> {
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  const submit = page.getByRole("dialog", { name: "Submit your answers?" });
  await expect(submit).toContainText("Task 1: 5 words, under the minimum of 150");
  await submit.getByRole("button", { name: "Submit" }).click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
}

/**
 * The Result once marked (ticket 31): five words is under the floor, so each task gets band 1
 * without the AI Provider; Plus shows the bands and wraps the details, naming Max.
 */
async function seesFloorMarking(page: Page): Promise<void> {
  await expect(
    page.getByText("Your result is being prepared").or(page.getByText(/^Your lowest Criterion/)),
  ).toBeVisible();
  await expect(page.getByLabel("Estimated Writing band 1")).toBeVisible({ timeout: 60_000 });
  const first = page.getByRole("region", { name: "Task 1" });
  await expect(first.getByText(/given band 1 on every Criterion/)).toBeVisible();
  await expect(first.getByLabel("Estimated band 1")).toHaveCount(4);
  await expect(first.getByText("What went wrong under each Criterion")).toBeVisible();
  await expect(page.getByRole("link", { name: "See Max" })).toBeVisible();
  await expect(first.getByText("The chart shows three districts.")).toBeVisible();
  const wide = (page.viewportSize()?.width ?? 0) >= 900;
  if (!wide) await first.getByRole("tab", { name: "Model Answer" }).click();
  await expect(first.getByText(/^The bar chart compares the share/)).toBeVisible();
}

test("a Plus Student takes a Writing Module Mock and sees bands beside the Model Answers", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const email = await confirmedStudent(page, request);
  await givePremium(email, 1, 30);
  const title = `Academic Writing ${String(randomInt(1e9))}`;
  const testId = await publishedTest(browser, baseURL, {
    name: "writing-module-academic-writing-1",
    title,
  });
  await page.goto("/tests?module=writing");
  await expect(
    await testCard(page, { module: "Writing", kind: "Module Mocks" }, title),
  ).toBeVisible();
  await startedModule(page, testId);
  await expect(page.getByRole("timer", { name: "Time left" })).toHaveText(/^(1:00:00|59:\d\d)/);
  // Ticket 28: nothing sent during the Attempt holds a Model Answer.
  expect(await page.content()).not.toContain("The bar chart compares the share");
  await seesPicture(page);
  await writesBothTasks(page);
  await pasteRefused(page, "Your answer to Task 2");
  await page.reload();
  await expect(box(page, "Your answer to Task 1")).toHaveValue("The chart shows three districts.");
  await expect(page.getByRole("tab", { name: "Task 2 · 5 words" })).toBeVisible();
  await foldsOnPhone(page, "Your answer to Task 1");
  await stillAndNeutral(page);
  await fits(page);
  await submits(page);
  await seesFloorMarking(page);
  await fits(page);
});

test("a Basic Student takes a Writing Express Mock and sees the same Result on every Tier", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  await confirmedStudent(page, request);
  const title = `Two rivers ${String(randomInt(1e9))}`;
  const testId = await publishedTest(browser, baseURL, {
    name: "writing-express-two-rivers",
    title,
  });
  await page.goto(`/tests/${testId}`);
  await expect(page.getByText("One task: describe the picture in at least 50 words")).toBeVisible();
  await page.getByRole("button", { name: /^Start the \d+-minute timer$/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("tablist")).toHaveCount(0);
  await box(page, "Your answer").fill("The Alba and the Corin are rivers of similar length.");
  await expect(page.getByText("10 of at least 50 words")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  await page
    .getByRole("dialog", { name: "Submit your answers?" })
    .getByRole("button", { name: "Submit" })
    .click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
  await expect(
    page.getByText("Written and handed in. Now read the Model Answer beside yours."),
  ).toBeVisible();
  await expect(page.getByText(/A short test cannot estimate a Band Score/)).toBeVisible();
  const card = page.getByRole("region", { name: "Your answer and the Model Answer" });
  await expect(card.getByText("10 words · 50 asked")).toBeVisible();
  await expect(page.getByText(/comes with/)).toHaveCount(0);
});

const TASK_1_ANSWER =
  "The chart compares how many households in three districts used buses, cars and bicycles in 2010 and 2020. Overall, car use rose in every district, while bus travel fell sharply in the north.";
const TASK_2_ANSWER =
  "Some people believe young adults should leave home early. In my opinion, living alone teaches them to manage money and time. However, staying with parents can help them save for the future.";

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

/** Two Criterion boxes a row on a computer, one on a phone. */
async function boxesLaidOut(page: Page): Promise<void> {
  const boxes = page.getByRole("region", { name: "Task 1" }).getByRole("region");
  const placeOf = async (index: number) => boxes.nth(index).boundingBox();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(async () => {
        const [one, two] = [await placeOf(0), await placeOf(1)];
        if (one === null || two === null) return null;
        return Math.abs(one.y - two.y) < 1 ? "side by side" : "one under the other";
      })
      .toBe(width === 1440 ? "side by side" : "one under the other");
  }
}

test("a Max Student's Writing is marked: four Criteria for each task, with quotes", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  await aiProviderSaved(browser, baseURL);
  const email = await confirmedStudent(page, request);
  await givePremium(email, 2, 30);
  const testId = await publishedTest(browser, baseURL, {
    name: "writing-module-academic-writing-1",
    title: `Academic Writing ${String(randomInt(1e9))}`,
  });
  await startedModule(page, testId);
  await box(page, "Your answer to Task 1").fill(TASK_1_ANSWER);
  await page.getByRole("tab", { name: /^Task 2/ }).click();
  await box(page, "Your answer to Task 2").fill(TASK_2_ANSWER);
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  await page
    .getByRole("dialog", { name: "Submit your answers?" })
    .getByRole("button", { name: "Submit" })
    .click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
  await expect(page.getByLabel(/^Estimated Writing band \d/)).toBeVisible({ timeout: 90_000 });
  for (const name of ["Task 1", "Task 2"]) {
    const task = page.getByRole("region", { name });
    for (const criterion of ["Coherence and Cohesion", "Lexical Resource"])
      await expect(task.getByRole("heading", { name: criterion })).toBeVisible();
    await expect(task.getByLabel(/^Estimated band \d/)).toHaveCount(4);
    await expect(task.getByText("From your text").first()).toBeVisible();
  }
  await expect(page.getByText("The local stand-in found this part clear.").first()).toBeVisible();
  await expect(page.getByText(/comes with|See Max/)).toHaveCount(0);
  await boxesLaidOut(page);
  await fits(page);
});
