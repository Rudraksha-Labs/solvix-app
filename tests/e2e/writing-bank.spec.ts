import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import type { Page } from "@playwright/test";
import { z } from "zod";

import { zipFiles } from "@/lib/zip";

import { ADMIN_SESSION } from "./support/admin";
import { expect, test } from "./support/accounts";

// Ticket 28: Writing Tests in the Question Bank (stories 221 and 222), at 1440 and 390 px
// against the running local stack. An Admin imports a Writing Module folder without its Task 1
// picture: it arrives as a Draft listing the picture; the Test's page shows each task with its
// Criteria, its minimum and its Model Answer's word count; the Admin adds the picture, which then
// shows from the private store, and the Test can be published.

const EXAMPLES = path.resolve(import.meta.dirname, "../../docs/solvix-test-format/examples");
const WRITING = "writing-module-academic-writing-1";
const CHART = "internet-access-chart.png";
const STORE = "http://localhost:9100";

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

/** The example's test.json alone, its title made this run's own. */
function draftZip(title: string): Buffer {
  const folder = path.join(EXAMPLES, WRITING);
  const json = z
    .record(z.string(), z.unknown())
    .parse(JSON.parse(readFileSync(path.join(folder, "test.json"), "utf8")));
  const bytes = new TextEncoder().encode(JSON.stringify({ ...json, title }));
  return Buffer.from(zipFiles([{ name: `${WRITING}/test.json`, bytes }]));
}

function chart(): Buffer {
  return readFileSync(path.join(EXAMPLES, WRITING, CHART));
}

async function expectFits(page: Page): Promise<void> {
  for (const look of LOOKS) {
    await page.setViewportSize({ width: look.width, height: 900 });
    await expect
      .poll(
        () =>
          page.evaluate((theme) => {
            document.documentElement.dataset["theme"] = theme;
            const targets = [...document.querySelectorAll("main a, main button, main input")];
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
}

/** Each task with its Criteria, minimum and Model Answer, and the note on when Students see it. */
async function seesTasks(page: Page): Promise<void> {
  const first = page.getByRole("region", { name: "Task 1", exact: true });
  const second = page.getByRole("region", { name: "Task 2", exact: true });
  await expect(first).toContainText("Task 1 Criteria.");
  await expect(first).toContainText("Marked on: Task Achievement");
  await expect(first).toContainText("Students write at least 150 words.");
  await expect(first).toContainText(/\d+ words/);
  await expect(first).toContainText("The Model Answer is shown to Students only after the test.");
  await expect(second).toContainText("Task 2 Criteria.");
  await expect(second).toContainText("Marked on: Task Response");
  await expect(second).toContainText("Students write at least 250 words.");
}

/** Task 1's picture, shown from the private store. */
async function seesPicture(task: ReturnType<Page["getByRole"]>): Promise<void> {
  const picture = task.getByRole("img", { name: `The picture for Task 1: ${CHART}` });
  await expect(picture).toHaveAttribute("src", new RegExp(`^${STORE}/`));
  await expect
    .poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
}

test.describe(() => {
  test.use({ storageState: ADMIN_SESSION });

  test("an Admin imports a Writing Test, adds its picture and sees each task", async ({ page }) => {
    const title = `Academic Writing ${String(randomInt(1e9))}`;
    await page.goto("/admin/tests/import");
    await page.getByLabel("A .zip, or the files of one Test folder").setInputFiles({
      name: "writing.zip",
      mimeType: "application/zip",
      buffer: draftZip(title),
    });
    await page.getByRole("button", { name: "Import" }).click();
    await expect(page.getByText(`Imported as a Draft: ${title}`)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(`these files are missing: ${CHART}`).first()).toBeVisible();

    await page.goto("/admin/tests?module=writing&state=draft");
    await page
      .getByRole("listitem")
      .filter({ hasText: title })
      .getByRole("link", { name: title })
      .click();
    await expect(page.getByText(`these files are missing: ${CHART}`).first()).toBeVisible();
    await seesTasks(page);
    const first = page.getByRole("region", { name: "Task 1", exact: true });
    await expect(first).toContainText(`${CHART} is not added yet`);
    await expectFits(page);

    await page
      .getByLabel(`Add ${CHART}`)
      .setInputFiles({ name: CHART, mimeType: "image/png", buffer: chart() });
    await expect(page.getByText("Added", { exact: true })).toBeVisible();
    await seesPicture(first);
    await expect(page.getByText("Nothing is missing: it can be published.")).toBeVisible();
    await expectFits(page);
  });
});
