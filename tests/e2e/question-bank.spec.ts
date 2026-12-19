import { randomInt } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import type { Page } from "@playwright/test";
import { z } from "zod";

import { zipFiles } from "@/lib/zip";

import { ADMIN_SESSION, importZip } from "./support/admin";
import { silentMp3 } from "./support/audio";
import { expect, test } from "./support/accounts";

// Ticket 17: importing Tests (stories 209 to 214, 232), at 1440 and 390 px against the running
// local stack. An Admin imports an example folder as a zip, reads the report, opens the Draft,
// adds its missing recording, finds it in the Question Bank with the filters, and downloads the
// format; the upload and download addresses answer "not found" to a visitor.

const EXAMPLES = path.resolve(import.meta.dirname, "../../docs/solvix-test-format/examples");
const LIBRARY = "listening-express-joining-the-library";

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

/**
 * The example folder as a zip, its title made this run's own and its one recording an audio
 * file not yet added (decision 204).
 */
function exampleZip(title: string): Buffer {
  const folder = path.join(EXAMPLES, LIBRARY);
  const files = readdirSync(folder).map((name) => {
    const bytes = readFileSync(path.join(folder, name));
    if (name !== "test.json") return { name: `${LIBRARY}/${name}`, bytes: new Uint8Array(bytes) };
    const json = z.record(z.string(), z.unknown()).parse(JSON.parse(bytes.toString("utf8")));
    const listening = {
      ...z.record(z.string(), z.unknown()).parse(json["listening"]),
      recording: { audio: "library.mp3" },
    };
    const changed = JSON.stringify({ ...json, title, listening });
    return { name: `${LIBRARY}/${name}`, bytes: new TextEncoder().encode(changed) };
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
}

test.describe(() => {
  test.use({ storageState: ADMIN_SESSION });

  test("an Admin imports a folder, opens the Draft, adds its recording and finds it", async ({
    page,
  }) => {
    const title = `Joining the library ${String(randomInt(1e9))}`;
    await importZip(
      page,
      { name: "library.zip", buffer: exampleZip(title) },
      page.getByRole("heading", { name: "0 Tests accepted, 1 as a Draft, 0 refused" }),
    );
    await expect(page.getByText(`Imported as a Draft: ${title}`)).toBeVisible();
    await expect(page.getByRole("region", { name: "Recent imports" })).toContainText("library.zip");
    await expectFits(page);

    await page.getByRole("link", { name: "Open the Draft" }).click();
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await expect(page.getByText("Missing", { exact: true })).toBeVisible();
    await expectFits(page);
    await page
      .getByLabel("Add library.mp3")
      .setInputFiles({ name: "library.mp3", mimeType: "audio/mpeg", buffer: silentMp3() });
    await expect(page.getByText("Added", { exact: true })).toBeVisible();

    await page.goto("/admin/tests");
    await page
      .getByRole("navigation", { name: "Module" })
      .getByRole("link", { name: "Listening" })
      .click();
    await expect(page).toHaveURL(/module=listening/);
    await page.getByLabel("State").selectOption("draft");
    await expect(page).toHaveURL(/state=draft/);
    await expect(page.getByRole("link", { name: title })).toBeVisible();
    await expectFits(page);
  });

  test("an Admin reads the format and downloads it with its examples", async ({ page }) => {
    await page.goto("/admin/tests");
    await page.getByRole("link", { name: "Read the format" }).click();
    await expect(
      page.getByRole("heading", { name: "The Standard Test Format", level: 1 }),
    ).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "The whole format folder (.zip)" }).click();
    expect((await download).suggestedFilename()).toBe("solvix-test-format.zip");
    await expectFits(page);
  });
});

test("the upload and download addresses answer not found to a visitor", async ({ request }) => {
  const imported = await request.post("/api/admin/uploads/tests?name=x.zip", {
    headers: { "content-type": "application/zip", origin: "http://localhost:3000" },
    data: exampleZip("x"),
  });
  expect(imported.status()).toBe(404);
  expect((await request.get("/api/admin/test-format/solvix-test-format")).status()).toBe(404);
});
