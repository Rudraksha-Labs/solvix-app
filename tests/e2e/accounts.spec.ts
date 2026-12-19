import {
  codeFor,
  expect,
  LIGHT_PAPER,
  logIn,
  newEmail,
  PASSWORD,
  signUp,
  subjectsTo,
  test,
} from "./support/accounts";
import { chooseThemeInBrowser } from "./support/theme";

// Ticket 06: sign up, confirm with the code from the mail catcher, log out and log in, at 1440
// and 390 px (the two projects), against the running local stack with its mail catcher.

test("sign up, confirm with the emailed code, log out and log in again", async ({
  page,
  request,
}) => {
  const email = newEmail();
  await signUp(page, email);
  await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  await expect(page.getByText("Confirm your email before your first test")).toHaveCount(0);

  await page.getByLabel("Profile: Sita Gurung").click();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);

  await logIn(page, email);
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
});

test("a visitor goes to log in and comes back to the page they asked for", async ({
  page,
  request,
}) => {
  const email = newEmail();
  await signUp(page, email);
  await page.goto("/?from=e2e");
  await expect(page).toHaveURL(/\/login\?next=%2F%3Ffrom%3De2e$/);
  await logIn(page, email);
  await expect(page).toHaveURL(/\/\?from=e2e$/);
  await expect(page.getByText("Confirm your email before your first test")).toBeVisible();
  await page.getByRole("link", { name: "Enter the code" }).click();
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
});

test("an email already registered looks the same on screen; only its owner is told, by email", async ({
  page,
  request,
}) => {
  const email = newEmail();
  await signUp(page, email);
  await signUp(page, email);
  await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
  await expect
    .poll(async () => subjectsTo(request, email), { timeout: 30_000 })
    .toContain("You already have a Solvix account");
});

test("a wrong code and a wrong password are refused with what to do", async ({ page }) => {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill("12");
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByText("Type the 6 digits from the email.")).toBeVisible();
  await page.getByLabel("Code").fill("000000");
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: /code is not right|Too many tries/ }),
  ).toBeVisible();

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("not-the-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "That email and password do not match." }),
  ).toHaveText("That email and password do not match. Check them and try again.");
});

test("the sign-up form says what each field needs before sending", async ({ page }) => {
  await page.goto("/signup");
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.getByText("Type your name.")).toBeVisible();
  await expect(page.getByText("Type an email address, like you@example.com.")).toBeVisible();
  await expect(page.getByText("Use at least 10 characters.")).toBeVisible();
  await expect(page.getByLabel("Your name")).toBeFocused();
  await expect(page.getByLabel(/Partner Code/i)).toHaveCount(0);
});

test("the sign-up, log-in and forgot password pages stay light whatever was chosen, with no theme switch", async ({
  page,
}) => {
  await chooseThemeInBrowser(page, "dark");
  for (const path of ["/signup", "/login", "/forgot-password", "/join-admin"]) {
    await page.goto(path);
    await page.evaluate(() => {
      document.documentElement.dataset["theme"] = "dark";
    });
    const ground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(ground).toBe(LIGHT_PAPER);
    await expect(page.getByRole("button", { name: /Switch to (dark|light) theme/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Solvix home" })).toBeVisible();
    await expect(page.getByTestId("mark-shapes")).toBeVisible();
  }
});

test("Better Auth's own addresses are not open to the browser", async ({ request, baseURL }) => {
  const response = await request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL ?? "" },
    data: { name: "Eve", email: newEmail(), password: PASSWORD, role: "admin" },
  });
  expect(response.status()).toBe(404);
});

test("the pages never scroll sideways, at 360 px too", async ({ page }) => {
  for (const width of [360, 390, 820, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/signup", "/login", "/forgot-password", "/join-admin"]) {
      await page.goto(path);
      const wide = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(wide, `${path} at ${String(width)} px`).toBe(false);
    }
  }
});
