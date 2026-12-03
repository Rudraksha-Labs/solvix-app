import { randomInt } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import type { Browser, Page } from "@playwright/test";
import { z } from "zod";

import { zipFiles } from "@/lib/zip";

import { expect, logIn, newEmail, signUp, test } from "./support/accounts";
import { ADMIN_SESSION, withBase } from "./support/admin";
import { openNotificationsPage } from "./support/notifications";

// Ticket 18: publishing, hiding, copying, downloading and deleting a Test (stories 209 and 226
// to 231), at 1440 and 390 px against the running local stack. An Admin imports a complete
// Reading Express folder, reads its content with the answers, publishes it, hides it, copies
// it, downloads the copy and deletes it; a Student is told that new Tests are ready.

const EXAMPLES = path.resolve(import.meta.dirname, "../../docs/solvix-test-format/examples");
const ROOFTOP = "reading-express-rooftop-gardens";

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

function readingZip(title: string): Buffer {
  const folder = path.join(EXAMPLES, ROOFTOP);
  const files = readdirSync(folder).map((name) => {
    const bytes = readFileSync(path.join(folder, name));
    const json = z.record(z.string(), z.unknown()).parse(JSON.parse(bytes.toString("utf8")));
    return {
      name: `${ROOFTOP}/${name}`,
      bytes: new TextEncoder().encode(JSON.stringify({ ...json, title })),
    };
  });
  return Buffer.from(zipFiles(files));
}

async function expectFits(page: Page): Promise<void> {
  for (const look of LOOKS) {
    await page.setViewportSize({ width: look.width, height: 900 });
    await expect
      .poll(
        () =>
          page.evaluate((theme) => {
            document.documentElement.dataset["theme"] = theme;
            const targets = [
              ...document.querySelectorAll("main a, main button, main input, main select"),
            ];
            return {
              sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
              small: targets
                .map((one) => one.getBoundingClientRect())
                .filter((box) => box.width > 0 && box.height < 43.5).length,
            };
          }, look.theme),
        { message: `${look.theme} at ${String(look.width)} px` },
      )
      .toEqual({ sideways: false, small: 0 });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

/** Imports the Reading example under this title and opens its page. */
async function importAndOpen(page: Page, title: string): Promise<void> {
  await page.goto("/admin/tests/import");
  await page.getByLabel("A .zip, or the files of one Test folder").setInputFiles({
    name: "rooftop.zip",
    mimeType: "application/zip",
    buffer: readingZip(title),
  });
  await page.getByRole("button", { name: "Import" }).click();
  await page.getByRole("link", { name: "Open the Test" }).click();
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
}

async function confirm(page: Page, opener: string, question: RegExp, yes: string): Promise<void> {
  await page.getByRole("main").getByRole("button", { name: opener, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: question });
  await dialog.getByRole("button", { name: yes }).click();
  await expect(dialog).toBeHidden();
}

async function adminPage(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  return context.newPage();
}

test("an Admin publishes, hides, copies, downloads and deletes a Test", async ({
  browser,
  baseURL,
}) => {
  const page = await adminPage(browser, baseURL);
  const title = `Rooftop gardens ${String(randomInt(1e9))}`;
  await importAndOpen(page, title);
  const content = page.getByRole("region", { name: "Content" });
  await expect(content).toContainText("Passage 1:");
  await expect(content.getByText("Accepted answers").first()).toBeVisible();
  await expect(page.getByText("Not taken yet")).toBeVisible();
  await expectFits(page);

  await confirm(page, "Publish", /^Publish “/, "Publish");
  await expect(
    page.getByRole("status").filter({ hasText: "Published. Students can take" }),
  ).toBeVisible();
  await expect(page.getByText("Students can take this Test.")).toBeVisible();

  await confirm(page, "Hide", /^Hide “/, "Hide the Test");
  await expect(
    page.getByText("Students cannot see this Test. Its Results are kept."),
  ).toBeVisible();

  await page.getByRole("main").getByRole("button", { name: "Copy", exact: true }).click();
  await expect(page.getByRole("heading", { name: `Copy of ${title}`, level: 1 })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("main").getByRole("link", { name: "Download", exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/^copy-of-rooftop-gardens-\d+\.zip$/);

  await confirm(page, "Delete", /^Delete “/, "Delete the Test");
  await expect(page).toHaveURL(/\/admin\/tests$/);
  await expect(page.getByRole("link", { name: `Copy of ${title}` })).toHaveCount(0);
  await page.getByRole("button", { name: `More actions for ${title}` }).click();
  await expect(page.getByRole("dialog", { name: title })).toContainText("Remove it for good.");
  await page.keyboard.press("Escape");
  await expectFits(page);
  await page.context().close();
});

test("a Student is told when new Tests are ready", async ({ page, browser, baseURL }) => {
  const email = newEmail();
  await signUp(page, email);
  await page.goto("/login");
  await logIn(page, email);
  const admin = await adminPage(browser, baseURL);
  const title = `Rooftop gardens ${String(randomInt(1e9))}`;
  await importAndOpen(admin, title);
  await confirm(admin, "Publish", /^Publish “/, "Publish");
  await expect(admin.getByText("Students can take this Test.")).toBeVisible();
  await admin.context().close();
  await openNotificationsPage(page);
  // Other runs publish Tests at the same time, and each publishing tells every Student once.
  await expect(
    page
      .getByRole("main")
      .getByRole("link", { name: /New Tests are ready/ })
      .first(),
  ).toBeVisible();
});

test("a Test's download answers not found to a visitor", async ({ request }) => {
  const response = await request.get(
    "/api/admin/tests/0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c/download",
  );
  expect(response.status()).toBe(404);
});
