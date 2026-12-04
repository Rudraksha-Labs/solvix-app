import type { Page } from "@playwright/test";

import { ADMIN_SESSION } from "./support/admin";
import { expect, test } from "./support/accounts";

// Ticket 30 (stories 244 to 246): Settings › AI Provider against the running local stack. An
// alias is refused with its reason; a pinned model and a key are saved, and the key is shown
// again only by its last four characters, never in the page. "Test the connection" is not run
// here: it would call a real provider (that is the hand-run `pnpm ai:check`).

test.use({ storageState: ADMIN_SESSION });

async function openSection(page: Page): Promise<void> {
  await page.goto("/admin/settings");
  await page.getByRole("button", { name: /^AI Provider/ }).click();
  await expect(page.getByText("How Marking is kept steady")).toBeVisible();
}

test("an alias is refused with its reason; a pinned model is saved and its key shown only by its end", async ({
  page,
}, info) => {
  // One project changes the shared Setting, so the two never cross.
  test.skip(info.project.name !== "desktop", "changes the shared AI Provider Setting");
  const key = `sk-e2e-${String(Date.now())}-Q7ZK`;
  await openSection(page);
  await page.getByLabel("AI Provider", { exact: true }).selectOption("openai");
  await page.getByLabel("Model").fill("gpt-4o");
  await page.getByLabel("Calls a minute, at most").fill("30");
  const newKey = page.getByLabel("New API key");
  if (await newKey.isHidden())
    await page.getByRole("button", { name: "Replace the API key" }).click();
  await page.getByLabel("New API key").fill(key);
  await page.getByRole("button", { name: "Save the AI Provider" }).click();
  await expect(page.locator("main").getByRole("alert").first()).toContainText(
    "That name can point to a newer model later",
  );

  await page.getByLabel("Model").fill("gpt-4o-2024-08-06");
  await page.getByRole("button", { name: "Save the AI Provider" }).click();
  await expect(
    page.locator("[role=status]").getByText("Saved. This is live now.").first(),
  ).toBeVisible();

  await openSection(page);
  await expect(page.getByText("ends in Q7ZK")).toBeVisible();
  await expect(page.getByText("Pinned to gpt-4o-2024-08-06")).toBeVisible();
  expect(await page.content()).not.toContain(key);

  await page.getByRole("button", { name: /^History/ }).click();
  await expect(page.getByText(/key ending in Q7ZK$/).first()).toBeVisible();
  expect(await page.content()).not.toContain(key);
});

/** True when the page scrolls sideways at this width in this theme. */
async function scrollsSideways(page: Page, theme: string, width: number): Promise<boolean> {
  await page.evaluate((chosen) => {
    document.documentElement.dataset["theme"] = chosen;
  }, theme);
  await page.setViewportSize({ width, height: 900 });
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
}

const TARGETS = "main button:visible, main input:visible, main select:visible";

test("the AI Provider section fits every width with 44 px targets, in light and dark", async ({
  page,
}) => {
  await openSection(page);
  for (const [theme, width] of ["light", "dark"].flatMap((t) =>
    [1440, 1024, 820, 390, 360].map((w) => [t, w] as const),
  ))
    expect(await scrollsSideways(page, theme, width), `${theme} at ${String(width)} px`).toBe(
      false,
    );
  const boxes = await page.locator(TARGETS).evaluateAll((all) =>
    all.map((one) => ({
      name: one.id || one.textContent,
      height: one.getBoundingClientRect().height,
    })),
  );
  expect(boxes.length).toBeGreaterThan(5);
  for (const box of boxes) expect(box.height, box.name).toBeGreaterThanOrEqual(44);
});
