import type { Page } from "@playwright/test";

import { dateWords, dayMonthWords, nextNepalMonthStart } from "@/lib/time";

import { expect, logIn, newEmail, signUp, test } from "./support/accounts";
import { givePremium, giveTrial } from "./support/premium";

// Ticket 14: the Monthly Allowance on Home and the real Tier on the badge, at 1440 and 390 px
// (the two projects), against the running local stack. Trials and Premium Periods are created
// directly until tickets 15 and 38. Changing an allowance in Settings is in admin-settings.spec.ts.

const DAY = 24 * 60 * 60 * 1000;

/** A new Student, logged in, on Home; answers their email. */
async function asNewStudent(page: Page): Promise<string> {
  const email = newEmail();
  await signUp(page, email);
  await page.goto("/login");
  await logIn(page, email);
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  return email;
}

function panel(page: Page): ReturnType<Page["getByRole"]> {
  return page.getByRole("region", { name: "Monthly Allowance" });
}

test("Home shows what is left of each kind this month and when the count starts again", async ({
  page,
}) => {
  await asNewStudent(page);
  const restartsOn = dayMonthWords(nextNepalMonthStart(new Date()));
  await expect(panel(page)).toContainText(
    `Each mock you start uses one. The count starts again on ${restartsOn}.`,
  );
  await expect(
    panel(page).getByRole("img", { name: /^Express Mocks: (\d+) of \1 left$/ }),
  ).toBeVisible();
  await expect(
    panel(page).getByRole("img", { name: "Module Mocks: Comes with Plus" }),
  ).toBeVisible();
  await expect(panel(page).locator('[data-kind="full"]')).toContainText("Coming soon");
  await expect(page.getByRole("link", { name: /^Your Tier: Basic\. See Tiers$/ })).toBeVisible();
});

test("a Trial shows on the badge with the word Trial, gives its Tier's allowance and its end", async ({
  page,
}) => {
  const email = await asNewStudent(page);
  await giveTrial(email, 1, 3);
  await page.reload();
  const badge = page.getByRole("link", { name: "Your Tier: Plus, on a Trial. See Tiers" });
  await expect(badge).toBeVisible();
  await expect(badge.getByText("Trial", { exact: true })).toBeVisible();
  await expect(
    panel(page).getByRole("img", { name: /^Module Mocks: (\d+) of \1 left$/ }),
  ).toBeVisible();

  await page.goto("/settings/tier");
  const tier = page.getByRole("region", { name: "Tier" });
  const ends = dateWords(new Date(Date.now() + 3 * DAY));
  await expect(tier).toContainText(`Your Trial ends on ${ends}. No Premium Period is running.`);
  await expect(tier.getByText("Trial", { exact: true })).toBeVisible();
});

test("a Premium Period shows its Tier on the badge and its end in Settings", async ({ page }) => {
  const email = await asNewStudent(page);
  await givePremium(email, 2, 30);
  await page.reload();
  await expect(page.getByRole("link", { name: "Your Tier: Max. See Tiers" })).toBeVisible();
  await page.goto("/settings/tier");
  const ends = dateWords(new Date(Date.now() + 30 * DAY));
  await expect(page.getByRole("region", { name: "Tier" })).toContainText(
    `Your Premium Period ends on ${ends}.`,
  );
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

test("Home with the allowance, and the Trial badge, fit every width in light and dark", async ({
  page,
}) => {
  const email = await asNewStudent(page);
  await giveTrial(email, 2, 3);
  await page.reload();
  await expect(panel(page)).toBeVisible();
  for (const [theme, width] of ["light", "dark"].flatMap((t) =>
    [1440, 1300, 1024, 820, 390, 360].map((w) => [t, w] as const),
  )) {
    expect(await scrollsSideways(page, theme, width), `${theme} at ${String(width)} px`).toBe(
      false,
    );
    await expectTrialBadgeFits(page, width);
  }
});

/** The Trial badge shows the word Trial, is at least 44 px tall and does not cut the Tier's name. */
async function expectTrialBadgeFits(page: Page, width: number): Promise<void> {
  const badge = page.getByRole("link", { name: /^Your Tier: .+, on a Trial\. See Tiers$/ });
  await expect(badge.getByText("Trial", { exact: true })).toBeVisible();
  expect((await badge.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  const cut = await badge
    .locator("span")
    .first()
    .evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(cut, `the Tier's name is cut at ${String(width)} px`).toBe(false);
  const tab = await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link")
    .last()
    .boundingBox();
  const box = await badge.boundingBox();
  const covers = tab !== null && box !== null && !apart(tab, box);
  expect(covers, `the badge covers a tab at ${String(width)} px`).toBe(false);
}

type Box = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

/** True when two boxes do not meet. */
function apart(a: Box, b: Box): boolean {
  const sideways = a.x + a.width <= b.x || b.x + b.width <= a.x;
  return sideways || a.y + a.height <= b.y || b.y + b.height <= a.y;
}
