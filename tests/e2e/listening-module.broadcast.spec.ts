import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Page } from "@playwright/test";
import sharp from "sharp";

import { zipFiles } from "@/lib/zip";

import { codeFor, expect, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, importZip, withBase } from "./support/admin";
import { silentMp3 } from "./support/audio";
import { givePremium } from "./support/premium";

// Ticket 09 (decision 204; spec stories 10, 11 and 20): one recording for a whole Listening Test.
// An Admin imports an Express file of four parts and gets four Drafts, "Title (Part 1)" to "Title (Part 4)",
// each numbered from 1 and playing its own stretch. A Student takes a Module Mock whose four parts
// are four stretches of one audio file, with a table, a flow chart, a word list, a map and a
// "choose two" question; each fits every width, light and dark; the Result counts each number.

test.describe.configure({ timeout: 180_000 });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

const STRETCHES = [
  ["0:00", "0:02"],
  ["0:02", "0:04"],
  ["0:04", "0:06"],
  ["0:06", "0:08"],
] as const;

type Json = Readonly<Record<string, unknown>>;

const OPTIONS = [
  { id: "A", text: "On Monday" },
  { id: "B", text: "On Wednesday" },
  { id: "C", text: "On Friday" },
];

/** A plain Multiple Choice group, numbered `from` onwards. */
function choiceGroup(from: number, count: number, source: string): Json {
  return {
    type: "multiple_choice",
    instruction: "Choose the correct letter, A, B or C.",
    questions: Array.from({ length: count }, (_, index) => ({
      number: from + index,
      prompt: `When does the club meet, by speaker ${String(from + index)}?`,
      options: OPTIONS,
      answers: ["C"],
      source,
    })),
  };
}

/** Part 1: a table, a flow chart and a sentence group with a word list (questions 1 to 10). */
function firstPart(): Json {
  return {
    from: STRETCHES[0][0],
    to: STRETCHES[0][1],
    groups: [
      {
        type: "table_completion",
        instruction: "Complete the table below. Write ONE WORD AND/OR A NUMBER for each answer.",
        wordLimit: 1,
        table: {
          head: ["Room", "Cost each week"],
          rows: [
            ["Single", "£{1}"],
            ["Double", "£{2}"],
          ],
        },
        questions: [
          { number: 1, answers: ["95"], source: "0:01" },
          { number: 2, answers: ["140"], source: "0:01" },
        ],
      },
      {
        type: "flow_chart_completion",
        instruction: "Complete the flow chart. Write ONE WORD ONLY for each answer.",
        wordLimit: 1,
        steps: ["Fill in the {3} form", "Pay the {4}", "Collect the key"],
        questions: [
          { number: 3, answers: ["online"], source: "0:01" },
          { number: 4, answers: ["deposit"], source: "0:01" },
        ],
      },
      {
        type: "sentence_completion",
        instruction: "Complete the sentences. Choose the correct letter, A, B or C.",
        wordList: [
          { id: "A", text: "bank" },
          { id: "B", text: "library" },
          { id: "C", text: "station" },
        ],
        questions: [
          {
            number: 5,
            prompt: "The first meeting is at the ____.",
            answers: ["B"],
            source: "0:01",
          },
          { number: 6, prompt: "Tickets are sold at the ____.", answers: ["C"], source: "0:01" },
        ],
      },
      choiceGroup(7, 4, "0:01"),
    ],
  };
}

/** Part 2: a map and a "choose two" question (questions 11 to 20). */
function secondPart(): Json {
  const letters = ["A", "B", "C", "D", "E"].map((id) => ({ id }));
  return {
    from: STRETCHES[1][0],
    to: STRETCHES[1][1],
    groups: [
      {
        type: "map_labelling",
        image: "map.png",
        instruction: "Label the map below. Choose the correct letter, A to E.",
        optionsReusable: false,
        options: letters,
        questions: [
          { number: 11, prompt: "Café", answers: ["D"], source: "0:03" },
          { number: 12, prompt: "Car park", answers: ["A"], source: "0:03" },
          { number: 13, prompt: "Bike hire", answers: ["E"], source: "0:03" },
        ],
      },
      {
        type: "multiple_choice",
        choose: 2,
        instruction: "Choose TWO letters, A to E.",
        questions: [
          {
            number: 14,
            prompt: "Which TWO things must visitors bring?",
            options: [
              { id: "A", text: "A passport" },
              { id: "B", text: "A water bottle" },
              { id: "C", text: "A camera" },
              { id: "D", text: "Walking boots" },
              { id: "E", text: "A packed lunch" },
            ],
            answers: ["B", "D"],
            source: "0:03",
          },
        ],
      },
      choiceGroup(16, 5, "0:03"),
    ],
  };
}

function moduleZip(title: string, map: Buffer): Buffer {
  const test = {
    format: 2,
    module: "listening",
    kind: "module",
    title,
    listening: {
      recording: { audio: "town.mp3" },
      parts: [
        firstPart(),
        secondPart(),
        { from: STRETCHES[2][0], to: STRETCHES[2][1], groups: [choiceGroup(21, 10, "0:05")] },
        { from: STRETCHES[3][0], to: STRETCHES[3][1], groups: [choiceGroup(31, 10, "0:07")] },
      ],
    },
  };
  return Buffer.from(
    zipFiles([
      { name: "town/test.json", bytes: new TextEncoder().encode(JSON.stringify(test)) },
      { name: "town/town.mp3", bytes: new Uint8Array(silentMp3(6)) },
      { name: "town/map.png", bytes: new Uint8Array(map) },
    ]),
  );
}

/** An Express file of four parts, three questions each, numbered through the file. */
function expressZip(title: string): Buffer {
  const test = {
    format: 2,
    module: "listening",
    kind: "express",
    title,
    listening: {
      recording: { audio: "club.mp3" },
      parts: STRETCHES.map(([from, to], index) => ({
        from,
        to,
        groups: [choiceGroup(index * 3 + 1, 3, from)],
      })),
    },
  };
  return Buffer.from(
    zipFiles([
      { name: "club/test.json", bytes: new TextEncoder().encode(JSON.stringify(test)) },
      { name: "club/club.mp3", bytes: new Uint8Array(silentMp3(6)) },
    ]),
  );
}

async function mapPicture(): Promise<Buffer> {
  return sharp({ create: { width: 320, height: 200, channels: 3, background: "#d9e4dc" } })
    .png()
    .toBuffer();
}

async function publishedModuleMock(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const page = await context.newPage();
  const zip = moduleZip(`Around the town ${String(randomInt(1e9))}`, await mapPicture());
  await importAndOpenTest(page, "town.zip", zip);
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

const player = (page: Page) => page.getByRole("region", { name: "The recording" });
const questions = (page: Page) => page.getByRole("region", { name: "Questions", exact: true });

const heading = (page: Page) => player(page).getByRole("heading", { level: 2 });
const strip = (page: Page) =>
  page.getByRole("navigation", { name: "Questions" }).getByRole("button");

/** Sound check and the notice, then Part 1 plays (decision 215). */
async function startListening(page: Page, testId: string): Promise<void> {
  await page.goto(`/tests/${testId}`);
  await page.getByRole("button", { name: /^Start the \d+-minute timer$/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
  await player(page).getByRole("button", { name: "Play the test sound" }).click();
  await player(page).getByRole("button", { name: "I can hear it" }).click();
  const notice = player(page).getByRole("list");
  await expect(notice).toContainText("There are 4 parts.");
  await expect(notice).toContainText("After each part you get 30 seconds to check your answers.");
  await expect(notice).toContainText("The test ends by itself when the time is over.");
  await player(page).getByRole("button", { name: "Start the recording" }).click();
  await expect(heading(page)).toContainText("Part 1 of 4");
}

/** Part 1: a table gap and a word from the list, two right numbers. */
async function answerPartOne(page: Page): Promise<void> {
  const pane = questions(page);
  const table = pane.getByRole("region", { name: "Table to complete" });
  await expect(table.getByRole("columnheader", { name: "Cost each week" })).toBeVisible();
  await table.getByRole("textbox", { name: "Answer to question 1" }).fill("95");
  await expect(pane.getByText("Pay the")).toBeVisible();
  await expect(pane.getByRole("list", { name: "Words to choose from" })).toContainText("library");
  await pane.getByRole("combobox", { name: "Answer to question 5" }).selectOption("B");
}

/** From now on the first address asked for a map is refused, as one that ran out would be. */
async function refuseFirstMap(page: Page): Promise<void> {
  let first: string | null = null;
  await page.route(/X-Amz-Expires=/, async (route) => {
    const url = route.request().url();
    if (route.request().resourceType() === "image") first ??= url;
    if (url === first) await route.abort();
    else await route.continue();
  });
}

/** The map comes by an address that lasts an hour; "Try again" gets a new one (decision 249). */
async function mapComesBack(page: Page): Promise<void> {
  const pane = questions(page);
  await expect(pane.getByText("The diagram did not load.")).toBeVisible();
  // The signature's time is in seconds: a new address differs from the page's own.
  await pane.getByRole("button", { name: "Try again" }).click();
  const map = pane.getByRole("img", { name: /Label the map below/ });
  await expect(map).toHaveJSProperty("naturalWidth", 320);
  await expect(map).toHaveAttribute("src", /X-Amz-Expires=3600/);
}

/** Part 2: a place on the map and two picks, three right numbers. */
async function answerPartTwo(page: Page): Promise<void> {
  const pane = questions(page);
  await expect(pane.getByRole("img", { name: /Label the map below/ })).toBeVisible();
  await pane.getByRole("combobox", { name: /Café/ }).selectOption("D");
  await expect(pane.getByText("0 of two picked")).toBeVisible();
  // The box sits under its words, as a radio choice does: the Student presses the words.
  await pane.getByText("Walking boots", { exact: true }).click();
  await pane.getByText("A water bottle", { exact: true }).click();
  await expect(pane.getByRole("checkbox", { name: /Walking boots/ })).toBeChecked();
  await expect(pane.getByText("2 of two picked")).toBeVisible();
  await expect(pane.getByRole("checkbox", { name: /A camera/ })).toBeDisabled();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
}

/** No sideways scroll of the page, in light and dark, at every width. */
async function fits(page: Page): Promise<void> {
  for (const look of LOOKS) {
    await page.setViewportSize({ width: look.width, height: 800 });
    await expect
      .poll(
        () =>
          page.evaluate((theme) => {
            document.documentElement.dataset["theme"] = theme;
            return document.documentElement.scrollWidth > document.documentElement.clientWidth;
          }, look.theme),
        { message: `${look.theme} at ${String(look.width)} px` },
      )
      .toBe(false);
  }
}

test("a Student takes a Listening Module Mock of four stretches of one recording", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const size = page.viewportSize();
  await plusStudent(page, request);
  // Four short parts, and 30 seconds of checking time after each.
  test.setTimeout(240_000);
  const testId = await publishedModuleMock(browser, baseURL);
  await startListening(page, testId);
  // Only the part that has started is open (decision 215).
  await expect(strip(page)).toHaveCount(10);
  await expect(questions(page).getByRole("heading", { name: "Part 2" })).toHaveCount(0);
  await expect(heading(page)).toHaveText("Part 1 has finished", { timeout: 20_000 });
  await expect(player(page)).toContainText("You have 30 seconds to check your answers.");
  await expect(player(page)).toContainText(/Part 2 starts in \d+ seconds?\./);
  await expect(player(page).getByRole("button")).toHaveCount(0);
  await answerPartOne(page);
  await refuseFirstMap(page);
  // Part 2 starts by itself and its questions open; Part 1 stays open and can be changed.
  await expect(heading(page)).toContainText("Part 2 of 4", { timeout: 40_000 });
  await expect(strip(page)).toHaveCount(20);
  await expect(questions(page).getByRole("heading", { name: "Part 2" })).toBeInViewport();
  await mapComesBack(page);
  await answerPartTwo(page);
  const first = questions(page).getByRole("textbox", { name: "Answer to question 1" });
  await first.fill("59");
  await first.fill("95");
  await expect(heading(page)).toHaveText("The recording has finished", { timeout: 120_000 });
  await expect(player(page)).toContainText("Half a minute is left to check your answers.");
  await expect(strip(page)).toHaveCount(40);
  await page.reload();
  await expect(questions(page).getByText("2 of two picked")).toBeVisible();
  await fits(page);
  if (size !== null) await page.setViewportSize(size);
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  await page
    .getByRole("dialog", { name: "Submit your answers?" })
    .getByRole("button", { name: "Submit" })
    .click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
  const result = page.getByRole("main");
  await expect(result).toContainText("5 of 40");
  await expect(result).toContainText("An estimate, not an official IELTS score.");
  // A "choose two" question has a row for each of its numbers (ticket 05).
  for (const number of ["Question 14", "Question 15"])
    await expect(result.getByText(number, { exact: true })).toBeVisible();
  await expect(result).toContainText("B. A water bottle and D. Walking boots");
});

test.describe(() => {
  test.use({ storageState: ADMIN_SESSION });

  test("an Admin imports an Express file of four parts and gets four Drafts", async ({ page }) => {
    const title = `Joining the club ${String(randomInt(1e9))}`;
    await importZip(
      page,
      { name: "club.zip", buffer: expressZip(title) },
      page.getByRole("heading", { name: /^4 Tests accepted/ }),
    );
    for (const number of [1, 2, 3, 4])
      await expect(
        page.getByText(`Imported: ${title} (Part ${String(number)}) (club)`),
      ).toBeVisible();
    await page.getByRole("link", { name: "Open the Test" }).nth(1).click();
    await expect(page.getByRole("heading", { name: `${title} (Part 2)`, level: 1 })).toBeVisible();
    await expect(page.getByRole("main")).toContainText("0:02");
    await expect(page.getByRole("main")).toContainText("When does the club meet, by speaker 4?");
  });
});
