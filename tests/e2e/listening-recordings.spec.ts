import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import type { Page } from "@playwright/test";
import { z } from "zod";

import { zipFiles } from "@/lib/zip";

import { ADMIN_SESSION } from "./support/admin";
import { expect, test } from "./support/accounts";

// Ticket 26: Listening Tests in the Question Bank (stories 209, 220, 222 and 233), at 1440 and
// 390 px against the running local stack. An Admin imports a Listening folder without its audio
// file, sees in the list that it has no recording yet, adds the file from the Test's page, then
// sees it plays, plays it from the store, and checks the recordings again.

const EXAMPLES = path.resolve(import.meta.dirname, "../../docs/solvix-test-format/examples");
const LIBRARY = "listening-express-joining-the-library";
const MP3 = readFileSync(path.resolve(import.meta.dirname, "../fixtures/files/silence.mp3"));
const STORE = "http://localhost:9100";

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

/** The example's test.json alone, its title made this run's own. */
function draftZip(title: string): Buffer {
  const folder = path.join(EXAMPLES, LIBRARY);
  const json = z
    .record(z.string(), z.unknown())
    .parse(JSON.parse(readFileSync(path.join(folder, "test.json"), "utf8")));
  const bytes = new TextEncoder().encode(JSON.stringify({ ...json, title }));
  return Buffer.from(zipFiles([{ name: `${LIBRARY}/test.json`, bytes }]));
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

test.describe(() => {
  test.use({ storageState: ADMIN_SESSION });

  test("an Admin sees whether a Listening Test's recording plays, adds it and plays it", async ({
    page,
  }) => {
    const title = `Library recording ${String(randomInt(1e9))}`;
    await page.goto("/admin/tests/import");
    await page.getByLabel("A .zip, or the files of one Test folder").setInputFiles({
      name: "library.zip",
      mimeType: "application/zip",
      buffer: draftZip(title),
    });
    await page.getByRole("button", { name: "Import" }).click();
    await expect(page.getByText(`Imported as a Draft: ${title}`)).toBeVisible({ timeout: 20_000 });

    await page.goto("/admin/tests?module=listening&state=draft");
    const row = page.getByRole("listitem").filter({ hasText: title });
    await expect(row).toContainText("No recording yet");
    await row.getByRole("link", { name: title }).click();

    const recordings = page.getByRole("region", { name: "Recordings", exact: true });
    await expect(recordings).toContainText("The recording");
    await expect(recordings).toContainText("An audio file: library.mp3");
    await expect(recordings).toContainText("No file yet: add it under Pictures and recordings");
    await page
      .getByLabel("Add library.mp3")
      .setInputFiles({ name: "library.mp3", mimeType: "audio/mpeg", buffer: MP3 });
    await expect(page.getByText("Added", { exact: true })).toBeVisible();
    await expect(recordings.getByText("Plays", { exact: true })).toBeVisible();
    await expect(recordings.locator("audio")).toHaveCount(0);

    await recordings.getByRole("button", { name: "Play The recording" }).click();
    const audio = recordings.locator("audio");
    await expect(audio).toHaveAttribute("src", new RegExp(`^${STORE}/`));
    await expect(audio).toHaveAttribute("controls", "");

    await recordings.getByRole("button", { name: "Check the recordings again" }).click();
    await expect(page.getByRole("status")).toContainText("Checked. Every recording plays.");
    await expectFits(page);

    await page.goto("/admin/tests?module=listening&state=draft");
    await expect(page.getByRole("listitem").filter({ hasText: title })).toContainText("Plays");
    await expectFits(page);
  });
});
