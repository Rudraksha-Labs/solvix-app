import type { Page } from "@playwright/test";

import { ADMIN_SESSION, withBase } from "./support/admin";
import { asVisitor, expect, logIn, newEmail, signUp, test } from "./support/accounts";
import { openPremium, setPaymentMethods, TWO_METHODS } from "./support/payment";

// Ticket 10: the Settings page (stories 234 to 242) at 1440 and 390 px against the running
// local stack: a Setting change reaching a Student at once (TRD 11, Journeys), a change that
// makes no sense refused with its reason, the history, and every width.

test.use({ storageState: ADMIN_SESSION });

const NO_SESSION = { cookies: [], origins: [] };

async function renameFreeTier(page: Page, name: string): Promise<void> {
  await page.goto("/admin/settings");
  await page.locator("#st-name-0").fill(name);
  await page.getByRole("button", { name: "Save the Tiers" }).click();
  await expect(
    page.locator("[role=status]").getByText("Saved. This is live now.").first(),
  ).toBeVisible();
}

async function setFreeExpress(page: Page, value: string): Promise<void> {
  await page.goto("/admin/settings");
  await page.locator("#st-express-0").fill(value);
  await page.getByRole("button", { name: "Save the Tiers" }).click();
  await expect(
    page.locator("[role=status]").getByText("Saved. This is live now.").first(),
  ).toBeVisible();
}

// The tests that change a shared Setting run one after the other, so they never cross.
test.describe.serial("changing a shared Setting", () => {
  test("a renamed Tier reaches a Student at once, and the history says who changed it", async ({
    page,
    browser,
    baseURL,
    visitor,
  }, testInfo) => {
    // One project renames the shared free Tier, so two runs never cross.
    test.skip(testInfo.project.name !== "desktop", "renames a shared Setting; desktop only");
    const name = `Starter ${String(Date.now() % 100000)}`;
    try {
      await renameFreeTier(page, name);
      await page.getByRole("button", { name: /^History/ }).click();
      const line = page.getByRole("row", { name: new RegExp(`Basic: shown name`) }).first();
      await expect(line).toContainText(name);

      const theirs = await browser.newContext({ ...withBase(baseURL), storageState: NO_SESSION });
      const student = await theirs.newPage();
      await asVisitor(student, visitor);
      const email = newEmail();
      await signUp(student, email);
      await student.goto("/login");
      await logIn(student, email);
      await expect(
        student.getByRole("link", { name: `Your Tier: ${name}. See Tiers` }),
      ).toBeVisible();
      await theirs.close();
    } finally {
      await renameFreeTier(page, "Basic");
    }
  });

  test("a changed allowance reaches a Student on their next page (story 57, ticket 14)", async ({
    page,
    browser,
    baseURL,
    visitor,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "changes a shared Setting; desktop only");
    await page.goto("/admin/settings");
    const before = await page.locator("#st-express-0").inputValue();
    const theirs = await browser.newContext({ ...withBase(baseURL), storageState: NO_SESSION });
    try {
      const student = await theirs.newPage();
      await asVisitor(student, visitor);
      const email = newEmail();
      await signUp(student, email);
      await student.goto("/login");
      await logIn(student, email);
      const allowance = student.getByRole("region", { name: "Monthly Allowance" });
      await expect(
        allowance.getByRole("img", { name: `Express Mocks: ${before} of ${before} left` }),
      ).toBeVisible();
      await setFreeExpress(page, "3");
      await student.reload();
      await expect(
        allowance.getByRole("img", { name: "Express Mocks: 3 of 3 left" }),
      ).toBeVisible();
    } finally {
      await theirs.close();
      await setFreeExpress(page, before);
    }
  });
});

test("a negative allowance and a Trial of no days are refused with their reasons, and nothing is stored", async ({
  page,
}) => {
  await page.goto("/admin/settings");
  const express = page.locator("#st-express-1");
  const before = await express.inputValue();
  await express.fill("-1");
  await page.getByRole("button", { name: "Save the Tiers" }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveText(
    "Not saved. Express Mocks: give a whole number, 0 or more.",
  );
  await expect(express).toHaveAttribute("aria-invalid", "true");

  await page.getByRole("button", { name: /^Trial/ }).click();
  await page.getByLabel("Number of days").fill("0");
  await page.getByRole("button", { name: "Save the Trial" }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveText(
    "Not saved. A Trial has to last at least 1 day.",
  );

  await page.reload();
  await expect(page.locator("#st-express-1")).toHaveValue(before);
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

test("an Admin adds two Payment Methods with pictures and they are there after a reload (Payment Methods, ticket 02)", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "changes the shared Premium Setting");
  await setPaymentMethods(page, TWO_METHODS);
  await openPremium(page);
  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0).getByLabel("Name")).toHaveValue("eSewa");
  await expect(cards.nth(1).getByLabel("Name")).toHaveValue("NIC Asia (Fonepay)");
  await expect(cards.nth(1).getByLabel("Payment app")).toHaveValue("fonepay");
  await expect(
    cards.nth(1).getByRole("img", { name: "Payment picture for NIC Asia (Fonepay)" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^History/ }).click();
  await expect(page.getByText("Payment method added").first()).toBeVisible();
});

test("Settings › Premium with its Payment Methods fits every width with 44 px targets, in light and dark", async ({
  page,
}) => {
  await openPremium(page);
  if ((await page.getByRole("article").count()) === 0)
    await page.getByRole("button", { name: "Add a payment method" }).click();
  for (const [theme, width] of ["light", "dark"].flatMap((t) =>
    [1440, 1024, 820, 390, 360].map((w) => [t, w] as const),
  ))
    expect(await scrollsSideways(page, theme, width), `${theme} at ${String(width)} px`).toBe(
      false,
    );
  const boxes = await page
    .locator(`${TARGETS}, main label[for^="pm-picture-"]`)
    .evaluateAll((all) =>
      all
        .filter((one) => one.getAttribute("type") !== "file")
        .map((one) => ({
          name: one.id || one.textContent,
          height: one.getBoundingClientRect().height,
        })),
    );
  for (const box of boxes) expect(box.height, box.name).toBeGreaterThanOrEqual(44);
});

const TARGETS =
  "main button:visible, main input:not([type=radio]):not([role=switch]):visible, main select:visible, main label:has([role=switch])";

test("the Settings page fits every width with 44 px targets, in light and dark", async ({
  page,
}) => {
  await page.goto("/admin/settings");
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
  expect(boxes.length).toBeGreaterThan(10);
  for (const box of boxes) expect(box.height, box.name).toBeGreaterThanOrEqual(44);
});
