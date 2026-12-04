import { randomInt } from "node:crypto";

import type { Page } from "@playwright/test";

import { ADMIN_SESSION } from "./support/admin";
import { expect, test } from "./support/accounts";

// Ticket 29: adding a Test by hand and previewing it (stories 215 to 225), at the project's width
// against the running local stack. An Admin starts a Reading Express Mock, builds it in the form
// (a passage, a Sentence Completion group with two accepted answers and why it is right), sees it
// saved as a Draft with nothing missing, previews it as a Student would, sees the Result with the
// accepted answers (an Express Mock shows no explanations), and publishes it. Every screen fits at each width, light and dark; a radio's target
// is its label.

test.use({ storageState: ADMIN_SESSION });

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

async function expectFits(page: Page): Promise<void> {
  const size = page.viewportSize();
  for (const look of LOOKS) {
    await page.setViewportSize({ width: look.width, height: 900 });
    await expect
      .poll(
        () =>
          page.evaluate((theme) => {
            document.documentElement.dataset["theme"] = theme;
            const targets = [
              ...document.querySelectorAll(
                "main a, main button, main select, main input:not([type=radio]), main label:has(input[type=radio])",
              ),
            ];
            return {
              sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
              small: targets
                .filter((one) => {
                  const box = one.getBoundingClientRect();
                  return box.width > 0 && box.height < 43.5;
                })
                .map((one) => `${one.tagName} ${one.textContent.slice(0, 40)}`),
            };
          }, look.theme),
        { message: `${look.theme} at ${String(look.width)} px` },
      )
      .toEqual({ sideways: false, small: [] });
  }
  if (size !== null) await page.setViewportSize(size);
}

/** Starts a Reading Express Mock from the Question Bank and answers its form's address. */
async function startReading(page: Page): Promise<void> {
  await page.goto("/admin/tests");
  await page.getByRole("link", { name: "Add a Test" }).click();
  await expect(page.getByRole("heading", { name: "Add a Test", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open the form" })).toBeDisabled();
  await page.getByText("Reading", { exact: true }).click();
  await page.getByText("Express Mock", { exact: true }).click();
  await expectFits(page);
  await page.getByRole("button", { name: "Open the form" }).click();
  await expect(page).toHaveURL(/\/admin\/tests\/[0-9a-f-]{36}\/edit$/);
}

async function fillReading(page: Page, title: string): Promise<void> {
  await page.getByLabel("Title", { exact: true }).fill(title);
  await page.getByLabel("Title of the passage", { exact: true }).fill("The harbour town");
  await page
    .getByLabel("Paragraph A", { exact: true })
    .fill("The town grew up around its harbour, where boats came in.");
  await page
    .getByLabel("Question Type of the new group", { exact: true })
    .selectOption("sentence_completion");
  await page.getByRole("button", { name: "Add a question group" }).click();
  await page
    .getByLabel("The sentence of question 1", { exact: true })
    .fill("The town grew up around its ____.");
  const answer = page.getByLabel("Another accepted answer for question 1", { exact: true });
  await answer.fill("harbour");
  await answer.press("Enter");
  await answer.fill("harbor");
  await page.getByRole("button", { name: "Add an accepted answer" }).click();
  await page
    .getByLabel("Why the answer to question 1 is right", { exact: true })
    .fill("Paragraph A names it.");
  await expect(page.getByText("Saved as a Draft")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Nothing missing")).toBeVisible({ timeout: 15_000 });
}

async function previewAndSeeResult(page: Page, title: string): Promise<void> {
  await page.getByRole("button", { name: "Preview" }).first().click();
  await expect(page).toHaveURL(/\/preview$/);
  await expect(page.getByText(/Nothing is kept/)).toBeVisible();
  await page.getByRole("button", { name: "Start the preview" }).click();
  await expect(page.getByText(`Preview: ${title}`)).toBeVisible();
  const questionsTab = page.getByRole("tab", { name: "Questions" });
  if (await questionsTab.isVisible()) await questionsTab.click();
  await page.getByRole("textbox", { name: "Answer to question 1" }).fill("harbor");
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  await page
    .getByRole("dialog", { name: "Submit your answers?" })
    .getByRole("button", { name: "Submit" })
    .click();
  await expect(
    page.getByText(/^Preview: the Result as a .+ Student sees it\. Nothing was kept\.$/),
  ).toBeVisible();
  const answers = page.getByRole("region", { name: "Your answers" });
  await expect(answers.getByText("harbour or harbor")).toBeVisible();
  await expectFits(page);
  await page.getByRole("link", { name: "Back to the form" }).first().click();
  await expect(page).toHaveURL(/\/edit$/);
}

test("an Admin builds a Reading Test in the form, previews it and publishes it", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const title = `Harbour towns ${String(randomInt(1_000_000))}`;
  await startReading(page);
  await fillReading(page, title);
  await expectFits(page);
  await previewAndSeeResult(page, title);
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(title);
  await page.getByRole("button", { name: "Publish" }).first().click();
  const ask = page.getByRole("dialog", { name: `Publish “${title}”?` });
  await ask.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("button", { name: "Hide" }).first()).toBeVisible({ timeout: 15_000 });
  await page.goto("/admin/tests");
  await expect(page.getByText(title)).toBeVisible();
});

test("a Test with things missing cannot be published, and says what", async ({ page }) => {
  await startReading(page);
  await page.getByRole("button", { name: "Publish" }).first().click();
  const panel = page.getByRole("alert").filter({ hasText: "This Test cannot be published yet" });
  await expect(panel).toBeVisible({ timeout: 15_000 });
  await expect(
    panel.getByRole("button", { name: "The title is missing or empty", exact: true }),
  ).toBeVisible();
  await expectFits(page);
});
