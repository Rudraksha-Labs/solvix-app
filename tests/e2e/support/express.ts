import { randomInt } from "node:crypto";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { zipFiles } from "@/lib/zip";

import { codeFor, expect, newEmail, signUp } from "./accounts";
import { ADMIN_SESSION, importAndOpenTest, withBase } from "./admin";

/**
 * A small Reading Express Test written for these journeys (ticket 45): one passage about a ferry
 * and three Multiple Choice questions whose answer is always "The river lane" (B).
 */
const LANES = ["The willow lane", "The river lane", "The orchard lane"];

const choice = (number: number) => ({
  number,
  prompt: `Which lane leads to the ferry in line ${String(number)}?`,
  options: LANES.map((text, index) => ({ id: "ABC".charAt(index), text })),
  answers: ["B"],
  explanation: "The passage says the ferry waits at the end of the river lane.",
});

export function expressZip(title: string): Buffer {
  const json = {
    ...{ format: 2, module: "reading", kind: "express", title, minutes: 5 },
    reading: {
      passages: [
        {
          title: "The ferry",
          paragraphs: [{ letter: "A", text: "The ferry waits at the end of the river lane." }],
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
  return Buffer.from(zipFiles([{ name: "ferry-express/test.json", bytes }]));
}

export const newTitle = (): string => `Ferry lanes ${String(randomInt(1e9))}`;

/** A page logged in as the first Admin, in its own browser context. */
export async function adminPage(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  return context.newPage();
}

/** On a Test's admin page: publish it. */
export async function publish(admin: Page): Promise<void> {
  await admin.getByRole("main").getByRole("button", { name: "Publish", exact: true }).click();
  await admin
    .getByRole("dialog", { name: /^Publish “/ })
    .getByRole("button", { name: "Publish" })
    .click();
  await expect(admin.getByText("Students can take this Test.")).toBeVisible();
}

/** Import the ferry Test with this title and publish it; its id. */
export async function publishedFerry(
  browser: Browser,
  baseURL: string | undefined,
  title: string,
): Promise<string> {
  const admin = await adminPage(browser, baseURL);
  await importAndOpenTest(admin, "ferry.zip", expressZip(title));
  const id = /\/admin\/tests\/([0-9a-f-]{36})/.exec(admin.url())?.[1] ?? "";
  await publish(admin);
  await admin.context().close();
  return id;
}

/** A new Student, signed up and confirmed, on Home; their email. */
export async function confirmedStudent(page: Page, request: APIRequestContext): Promise<string> {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  return email;
}

export const isPhone = (page: Page): boolean => (page.viewportSize()?.width ?? 1440) < 760;

/** On a running ferry test: answer this many questions right, submit, and land on the Result. */
export async function answerAndSubmit(page: Page, right: number): Promise<void> {
  if (isPhone(page)) await page.getByRole("tab", { name: "Questions", exact: true }).click();
  for (let number = 1; number <= right; number += 1) {
    await page
      .getByRole("radiogroup", { name: `ferry in line ${String(number)}` })
      .getByText("The river lane")
      .click();
    await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  }
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  await page
    .getByRole("dialog", { name: "Submit your answers?" })
    .getByRole("button", { name: "Submit" })
    .click();
}

/** From a start page: the start confirmation, then the test, then the Result. */
export async function takeFromStartPage(page: Page, button: RegExp, right: number): Promise<void> {
  await page.getByRole("button", { name: button }).click();
  const confirm = page.getByRole("dialog", { name: "Start the test now?" });
  await expect(confirm).toContainText(/The 5-minute timer starts .+ cannot be paused/);
  await expect(confirm).toContainText(/It uses 1 of this month's Express Mocks/);
  await confirm.getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
  await answerAndSubmit(page, right);
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
}
