import type { Browser, Page } from "@playwright/test";

import { ADMIN_SESSION } from "./support/admin";
import {
  asVisitor,
  expect,
  logIn,
  newEmail,
  PASSWORD,
  sentTo,
  signUp,
  test,
} from "./support/accounts";
import { chooseThemeInBrowser } from "./support/theme";

// Ticket 12: the Student's Settings page (stories 15 to 18, 21 to 24 and 277) at 1440 and 390 px
// (the two projects), against the running local stack.

const SECTIONS = [
  "profile",
  "password",
  "goal",
  "consultancy",
  "tier",
  "appearance",
  "emails",
  "account",
];
const NEW_PASSWORD = "brand-new-horse-2";

/** A new Student, logged in on this page; their email. */
async function asNewStudent(page: Page): Promise<string> {
  const email = newEmail();
  await signUp(page, email);
  await page.goto("/login");
  await logIn(page, email);
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  return email;
}

/** The same Student on another device: a new browser, logged in. */
async function anotherDevice(browser: Browser, email: string, password = PASSWORD): Promise<Page> {
  const other = await (await browser.newContext()).newPage();
  await asVisitor(other);
  await other.goto("/login");
  await logIn(other, email, password);
  await expect(other.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  return other;
}

function section(page: Page, name: string): ReturnType<Page["getByRole"]> {
  return page.getByRole("region", { name });
}

/** Press a switch where a person does: on its track and words (the label). */
async function pressSwitch(scope: ReturnType<Page["getByRole"]>, name: string): Promise<void> {
  await scope.locator("label", { has: scope.page().getByRole("switch", { name }) }).click();
}

test("one section at a time: the menu on a computer, the list then a section on a phone", async ({
  page,
}, testInfo) => {
  await asNewStudent(page);
  await page.goto("/settings");
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  const menu = page.getByRole("navigation", { name: "Settings sections" });
  await expect(menu.getByRole("link")).toHaveText([
    "Profile",
    "Password",
    "Goal",
    "Consultancy",
    "Tier",
    "Appearance",
    "Emails",
    "Account",
  ]);
  if (testInfo.project.name === "desktop") {
    await expect(section(page, "Profile")).toBeVisible();
  } else {
    await expect(section(page, "Profile")).toBeHidden();
  }
  await menu.getByRole("link", { name: "Goal" }).click();
  await expect(page).toHaveURL(/\/settings\/goal$/);
  await expect(section(page, "Goal")).toBeVisible();
  await expect(page.getByRole("region")).toHaveCount(1);
  if (testInfo.project.name === "phone") {
    await expect(menu).toBeHidden();
    await page.getByRole("link", { name: "Back to Settings" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(menu).toBeVisible();
  } else {
    await expect(page.getByRole("link", { name: "Back to Settings" })).toBeHidden();
    const goal = menu.getByRole("link", { name: "Goal" });
    await expect
      .poll(async () => {
        const [mark, item] = await Promise.all([
          menu.locator("i").boundingBox(),
          goal.boundingBox(),
        ]);
        return mark !== null && item !== null && Math.abs(mark.y - item.y) < 1;
      })
      .toBe(true);
  }
  await page.goto("/settings/nothing-here");
  await sentTo(page, "/");
});

test("Profile: the name changes; the email is shown, not changeable, and the day of joining", async ({
  page,
}) => {
  const email = await asNewStudent(page);
  await page.goto("/settings/profile");
  const profile = section(page, "Profile");
  await expect(profile.getByText(email)).toBeVisible();
  await expect(profile.getByText("Not confirmed yet")).toBeVisible();
  await expect(profile.getByText("Your email cannot be changed here.")).toBeVisible();
  await expect(profile.getByText(/^Joined \d{1,2} [A-Z][a-z]{2} \d{4}$/)).toBeVisible();
  await profile.getByLabel("Your name").fill("<b>Sita</b>");
  await profile.getByRole("button", { name: "Save my name" }).click();
  await expect(profile.getByText("Use letters and spaces, without < or >.")).toBeVisible();
  await profile.getByLabel("Your name").fill("Sita Rai");
  await profile.getByRole("button", { name: "Save my name" }).click();
  await expect(profile.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(page.getByLabel("Your name")).toHaveValue("Sita Rai");
  await expect(page.getByRole("banner").getByLabel("Profile: Sita Rai")).toBeVisible();
});

test("Goal: a target band and a future exam date, kept", async ({ page }) => {
  await asNewStudent(page);
  await page.goto("/settings/goal");
  const goal = section(page, "Goal");
  await expect(goal.getByRole("link", { name: "Progress" })).toHaveAttribute("href", "/progress");
  await goal.getByLabel("Exam date").fill("2020-01-01");
  await goal.getByRole("button", { name: "Save my goal" }).click();
  await expect(goal.getByText("Choose a date after today.")).toBeVisible();
  await goal.getByLabel("Target Band Score").selectOption("7.5");
  const next = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await goal.getByLabel("Exam date").fill(next);
  await goal.getByRole("button", { name: "Save my goal" }).click();
  await expect(goal.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(page.getByLabel("Target Band Score")).toHaveValue("7.5");
  await expect(page.getByLabel("Exam date")).toHaveValue(next);
});

test("Password: changed with the current one, other devices logged out, this one kept", async ({
  page,
  browser,
}) => {
  const email = await asNewStudent(page);
  const phone = await anotherDevice(browser, email);
  await page.goto("/settings/password");
  const password = section(page, "Password");
  await expect(password.getByRole("listitem")).toHaveCount(2);
  await expect(password.getByText("This device")).toBeVisible();
  await password.getByLabel("Current password").fill("not-my-password");
  await password.getByLabel("New password").fill(NEW_PASSWORD);
  await password.getByRole("button", { name: "Change my password" }).click();
  await expect(password.getByText("That is not your current password.")).toBeVisible();
  await password.getByLabel("Current password").fill(PASSWORD);
  await password.getByRole("button", { name: "Change my password" }).click();
  await expect(password.getByRole("status")).toHaveText("Password changed");
  await page.reload();
  await expect(section(page, "Password").getByRole("listitem")).toHaveCount(1);
  await expect(section(page, "Password").getByText("Only this device is logged in.")).toBeVisible();
  await phone.goto("/settings");
  await expect(phone).toHaveURL(/\/login/);
  await logIn(phone, email, PASSWORD);
  await expect(phone.getByText(/do not match/)).toBeVisible();
  await logIn(phone, email, NEW_PASSWORD);
  await expect(phone).toHaveURL(/\/settings$/);
});

test("Password: log out of the other devices", async ({ page, browser }) => {
  const email = await asNewStudent(page);
  const laptop = await anotherDevice(browser, email);
  await page.goto("/settings/password");
  await section(page, "Password").getByRole("button", { name: "Log out of other devices" }).click();
  await expect(section(page, "Password").getByRole("status")).toHaveText(
    "Other devices logged out",
  );
  await expect(section(page, "Password").getByText("Only this device is logged in.")).toBeVisible();
  await laptop.goto("/");
  await expect(laptop).toHaveURL(/\/login/);
});

test("Appearance: the theme and animations are kept on the account, on every device", async ({
  page,
  browser,
}) => {
  const email = await asNewStudent(page);
  await page.goto("/settings/appearance");
  const look = section(page, "Appearance");
  const html = page.locator("html");
  await look.getByRole("button", { name: "Switch to dark theme" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(look.getByText("Dark is on")).toBeVisible();
  await expect(
    page.locator("header").getByRole("button", { name: /Switch to (light|dark) theme/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await pressSwitch(look, "Animations");
  await expect(html).toHaveAttribute("data-motion", "off");
  await expect(look.getByRole("status")).toHaveText("Saved");
  const other = await anotherDevice(browser, email);
  await expect(other.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(other.locator("html")).toHaveAttribute("data-motion", "off");
});

test("every page is light until a theme is chosen, even on a device set to dark", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await asNewStudent(page);
  for (const address of ["/", "/settings/appearance"]) {
    await page.goto(address);
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
    const ground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(ground, address).toBe("rgb(251, 246, 236)");
  }
  await expect(
    section(page, "Appearance").getByRole("button", { name: "Switch to dark theme" }),
  ).toBeVisible();
});

test("Emails: new Tests is off until turned on; the others are always sent, with why", async ({
  page,
}) => {
  const email = await asNewStudent(page);
  await page.goto("/settings/emails");
  const emails = section(page, "Emails");
  await expect(emails.getByText(`Sent to ${email}.`)).toBeVisible();
  const newTests = emails.getByRole("switch", { name: "New Tests" });
  await expect(newTests).not.toBeChecked();
  for (const fixed of [
    "Confirming your email address",
    "Resetting your password",
    "A Premium Request decided",
    "A Marking ready",
    "Your Premium Period ending and ended",
  ]) {
    await expect(emails.getByText(fixed, { exact: true })).toBeVisible();
  }
  await expect(emails.getByText(/^Always sent:/)).toHaveCount(5);
  await pressSwitch(emails, "New Tests");
  await expect(emails.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(section(page, "Emails").getByRole("switch", { name: "New Tests" })).toBeChecked();
});

test("Consultancy, Tier and Account", async ({ page }) => {
  await asNewStudent(page);
  await page.goto("/settings/consultancy");
  const consultancy = section(page, "Consultancy");
  await expect(consultancy.getByText(/You are not linked to a Consultancy/)).toBeVisible();
  await expect(consultancy.getByLabel("Partner Code")).toBeVisible();
  await page.goto("/settings/tier");
  const tier = section(page, "Tier");
  await expect(tier.getByText("Basic", { exact: true })).toBeVisible();
  await expect(tier.getByText("No Premium Period is running.")).toBeVisible();
  await tier.getByRole("link", { name: "See the Tiers" }).click();
  await expect(page).toHaveURL(/\/tiers$/);
  await page.goto("/settings/account");
  const account = section(page, "Account");
  await account.getByText("Delete my account").click();
  await expect(account.getByText(/An Admin deletes an account on request/)).toBeVisible();
  await account.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);
});

test("every section asks a visitor to log in first", async ({ page }) => {
  for (const id of SECTIONS) {
    const route = `/settings/${id}`;
    await page.goto(route);
    await expect(page, route).toHaveURL(
      (url) => url.pathname === "/login" && url.searchParams.get("next") === route,
    );
  }
});

test.describe(() => {
  test.use({ storageState: ADMIN_SESSION });

  test("an Admin opening a section goes to the admin area", async ({ page }) => {
    await page.goto("/settings/goal");
    await expect(page).toHaveURL(/\/admin$/);
  });
});

/** One section at one width: no sideways scroll and every target at least 44 px high. */
async function checkFits(page: Page, id: string, width: number): Promise<void> {
  await page.goto(`/settings/${id}`);
  await expect(page.locator("main h2")).toBeVisible();
  const where = `${id} at ${String(width)} px`;
  const found = await page.evaluate(() => ({
    sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    small: [
      ...document.querySelectorAll("main a, main button, main input, main select, main summary"),
    ]
      .filter((element) => !(element instanceof HTMLInputElement && element.type === "checkbox"))
      .map((element) => element.getBoundingClientRect())
      .filter((box) => box.width > 0 && box.height < 43.5).length,
  }));
  expect(found, where).toEqual({ sideways: false, small: 0 });
}

test("every section fits every width, in light and dark: no sideways scroll, 44 px targets", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "sets every width itself");
  test.setTimeout(180_000);
  await asNewStudent(page);
  const widths = [1440, 1024, 820, 390, 360];
  for (const colorScheme of ["light", "dark"] as const) {
    await chooseThemeInBrowser(page, colorScheme);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      await SECTIONS.reduce(
        (before, id) => before.then(() => checkFits(page, id, width)),
        Promise.resolve(),
      );
    }
  }
});
