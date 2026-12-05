import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Locator, Page } from "@playwright/test";
import sharp from "sharp";

import { zipFiles } from "@/lib/zip";

import {
  asVisitor,
  codeFor,
  expect,
  newEmail,
  signUp,
  skipPartnerCodeAsk,
  test,
} from "./support/accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./support/admin";

// Ticket 41 (stories 165 to 172; prototype: the Help button, "Report a problem" on a Result with
// a question, sent; My tickets; one ticket): a Student takes a Reading Express Test (no Help
// button during it), presses Help on the Result, chooses a question, writes what happened,
// attaches a screenshot and sends; the ticket is Open with its number, on My tickets and on its
// own page with where it was sent from and the screenshot (read through a short-lived address,
// "not found" for another Student). The pages and the dialog fit every width in light and dark.
// Publishing tells every Student, so this runs with the other broadcast journeys.

test.describe.configure({ timeout: 180_000 });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

const choice = (number: number) => ({
  number,
  prompt: `Which bridge crosses the river in line ${String(number)}?`,
  options: [
    { id: "A", text: "The old bridge" },
    { id: "B", text: "The rope bridge" },
    { id: "C", text: "The rail bridge" },
  ],
  answers: ["B"],
});

function expressZip(title: string): Buffer {
  const json = {
    ...{ format: 2, module: "reading", kind: "express", title, minutes: 5 },
    reading: {
      passages: [
        {
          title: "River crossings",
          paragraphs: [{ letter: "A", text: "Walkers cross the river on the rope bridge." }],
          groups: [
            {
              type: "multiple_choice",
              instruction: "Choose the correct letter, A, B or C.",
              questions: [1, 2, 3].map(choice),
            },
          ],
        },
      ],
    },
  };
  const bytes = new TextEncoder().encode(JSON.stringify(json));
  return Buffer.from(zipFiles([{ name: "support-express/test.json", bytes }]));
}

async function published(browser: Browser, baseURL: string | undefined, title: string) {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const admin = await context.newPage();
  await asVisitor(admin);
  await importAndOpenTest(admin, "support.zip", expressZip(title));
  const id = /\/admin\/tests\/([0-9a-f-]{36})/.exec(admin.url())?.[1] ?? "";
  await admin.getByRole("main").getByRole("button", { name: "Publish", exact: true }).click();
  await admin
    .getByRole("dialog", { name: /^Publish “/ })
    .getByRole("button", { name: "Publish" })
    .click();
  await expect(admin.getByText("Students can take this Test.")).toBeVisible();
  await context.close();
  return id;
}

async function confirmedStudent(page: Page, request: APIRequestContext): Promise<void> {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
}

function helpButton(page: Page): Locator {
  return page.getByRole("button", { name: "Get help or report a problem" });
}

/** Take the Express Test; the Help button is not there while it runs. */
async function takeExpress(page: Page, testId: string): Promise<void> {
  await page.goto(`/tests/${testId}`);
  await expect(helpButton(page)).toBeVisible();
  await page.getByRole("button", { name: "Start the 5-minute timer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
  await expect(helpButton(page)).toHaveCount(0);
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  await page
    .getByRole("dialog", { name: "Submit your answers?" })
    .getByRole("button", { name: "Submit" })
    .click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
}

const TEXT = "Question 2 says wrong, but the passage names the rope bridge.";

async function reportFromResult(page: Page): Promise<string> {
  await helpButton(page).click();
  const dialog = page.getByRole("dialog", { name: "Report a problem" });
  await expect(dialog.getByRole("radio", { name: "My Result or Band Score" })).toBeChecked();
  await dialog.getByLabel(/Which question/).selectOption("2");
  await dialog.getByLabel("Tell us what happened").fill(TEXT);
  const png = await sharp({
    create: { width: 40, height: 30, channels: 3, background: "#7b5cff" },
  })
    .png()
    .toBuffer();
  await dialog
    .getByLabel(/Attach a screenshot/)
    .setInputFiles({ name: "shot.png", mimeType: "image/png", buffer: png });
  await dialog.getByRole("button", { name: "Send" }).click();
  const sent = dialog.getByRole("status");
  await expect(sent).toContainText(/Sent\. Ticket ST-\d+ is open\./);
  const number = /ST-\d+/.exec((await sent.textContent()) ?? "")?.[0] ?? "";
  await dialog.getByRole("link", { name: "See my tickets" }).click();
  await expect(page).toHaveURL(`/tickets/${number}`);
  return number;
}

async function seesTheTicket(page: Page, number: string, title: string): Promise<void> {
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(TEXT);
  await expect(main).toContainText("Open");
  await expect(main).toContainText(`A Result: ${title}, question 2, with a screenshot.`);
  const shot = await page.request.get(`/api/support-tickets/${number}/screenshot`, {
    maxRedirects: 0,
  });
  expect(shot.status()).toBe(303);
  await main.getByRole("link", { name: "My tickets" }).click();
  await expect(page).toHaveURL("/tickets");
  const row = page.getByRole("list", { name: "Your tickets, newest first" }).getByRole("link");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(number);
  await expect(row).toContainText("My Result or Band Score");
  await expect(row).toContainText("Open");
}

async function anotherStudentCannotSee(
  browser: Browser,
  given: { baseURL: string | undefined; request: APIRequestContext },
  number: string,
): Promise<void> {
  const other = await browser.newContext(withBase(given.baseURL));
  const page = await other.newPage();
  await skipPartnerCodeAsk(page);
  await confirmedStudent(page, given.request);
  await page.goto(`/tickets/${number}`);
  await expect(page.getByText("This piece is missing")).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(TEXT);
  const shot = await page.request.get(`/api/support-tickets/${number}/screenshot`, {
    maxRedirects: 0,
  });
  expect(shot.status()).toBe(404);
  await expect(helpButton(page)).toBeVisible();
  await page.goto("/tickets");
  await expect(page.getByRole("heading", { name: "No tickets yet" })).toBeVisible();
  await other.close();
}

/** Scrolled to the end, no button or link of the page sits under the Help button. */
async function clearOfHelp(page: Page): Promise<void> {
  const under = await page.evaluate(() => {
    if (document.querySelector("[role=dialog]") !== null) return [];
    window.scrollTo(0, document.documentElement.scrollHeight);
    const help = document
      .querySelector("[aria-label='Get help or report a problem']")
      ?.getBoundingClientRect();
    if (help === undefined) return ["no Help button"];
    return [...document.querySelectorAll("main a, main button")]
      .filter((one) => {
        const box = one.getBoundingClientRect();
        const apart = box.right <= help.left || box.left >= help.right;
        return !(apart || box.bottom <= help.top || box.top >= help.bottom);
      })
      .map((one) => one.outerHTML.slice(0, 120));
  });
  expect(under).toEqual([]);
}

/** No sideways scroll and 44 px targets, in light and dark, at every width (desktop only). */
async function fits(page: Page, project: string): Promise<void> {
  if (project !== "broadcast-desktop") return;
  for (const look of LOOKS) {
    await page.setViewportSize({ width: look.width, height: 900 });
    await expect
      .poll(
        () =>
          page.evaluate((theme) => {
            document.documentElement.dataset["theme"] = theme;
            return {
              sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
              small: [...document.querySelectorAll("main a, main button, [role=dialog] button")]
                .filter((one) => {
                  const box = one.getBoundingClientRect();
                  return box.width > 0 && box.height < 43.5;
                })
                .map((one) => one.outerHTML.slice(0, 120)),
            };
          }, look.theme),
        { message: `${look.theme} at ${String(look.width)} px` },
      )
      .toEqual({ sideways: false, small: [] });
    if (look.theme === "light") await clearOfHelp(page);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

test("a Student reports a problem from a Result with a question and a screenshot, and follows it", async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  const title = `Rope bridges ${String(randomInt(1e6))}`;
  const testId = await published(browser, baseURL, title);
  await confirmedStudent(page, request);
  await takeExpress(page, testId);
  const number = await reportFromResult(page);
  await seesTheTicket(page, number, title);
  await fits(page, test.info().project.name);
  await page.goto(`/tickets/${number}`);
  await fits(page, test.info().project.name);
  await clearOfHelp(page);
  await helpButton(page).click();
  await fits(page, test.info().project.name);
});

test("another Student gets not found for the ticket and its screenshot", async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  const title = `Rope bridges ${String(randomInt(1e6))}`;
  const testId = await published(browser, baseURL, title);
  await confirmedStudent(page, request);
  await takeExpress(page, testId);
  const number = await reportFromResult(page);
  await anotherStudentCannotSee(browser, { baseURL, request }, number);
});
