import {
  asVisitor,
  codeFor,
  expect,
  logIn,
  newEmail,
  PASSWORD,
  signUp,
  subjectsTo,
  test,
} from "./support/accounts";

// Ticket 07: a forgotten password reset with the emailed code (stories 12 and 13), and too many
// tries slowed down with a clear message (story 14), at 1440 and 390 px.

const NEW_PASSWORD = "brand-new-horse-2";
const RESET_SUBJECT = "Your Solvix password reset code";

test("forgot password: a code by email, a new password, and every other device logged out", async ({
  page,
  browser,
  request,
}) => {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  await page.goto("/forgot-password");
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();

  const other = await browser.newContext();
  const visitor = await other.newPage();
  await asVisitor(visitor);
  await visitor.goto("/login");
  await visitor.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(visitor.getByRole("heading", { name: "Forgot your password?" })).toBeVisible();
  await visitor.getByLabel("Email").fill(email);
  await visitor.getByRole("button", { name: "Send the code" }).click();
  await expect(visitor.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
  await visitor.getByLabel("Code").fill(await codeFor(request, email, RESET_SUBJECT));
  await visitor.getByLabel("New password").fill(NEW_PASSWORD);
  await visitor.getByRole("button", { name: "Save my new password" }).click();
  await expect(visitor.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  await other.close();

  await page.reload();
  await expect(page).toHaveURL(/\/login/);
  await logIn(page, email, PASSWORD);
  await expect(page.getByRole("alert").filter({ hasText: "do not match" })).toBeVisible();
  await logIn(page, email, NEW_PASSWORD);
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
});

test("an address with no account gets the same next step, and no email", async ({
  page,
  request,
}) => {
  const email = newEmail();
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send the code" }).click();
  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
  await expect(page.getByText(`If ${email} has a Solvix account`)).toBeVisible();
  await page.getByLabel("Code").fill("123456");
  await page.getByLabel("New password").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Save my new password" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "That code is not right." }),
  ).toBeVisible();
  expect(await subjectsTo(request, email)).toEqual([]);

  await page.getByRole("button", { name: "Use another email" }).click();
  await expect(page.getByRole("heading", { name: "Forgot your password?" })).toBeVisible();
});

test("the forms say what each field needs before sending", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByRole("button", { name: "Send the code" }).click();
  await expect(page.getByText("Type an email address, like you@example.com.")).toBeVisible();
  await expect(page.getByLabel("Email")).toBeFocused();
  await page.getByLabel("Email").fill(newEmail());
  await page.getByRole("button", { name: "Send the code" }).click();
  await page.getByRole("button", { name: "Save my new password" }).click();
  await expect(page.getByText("Type the 6 digits from the email.")).toBeVisible();
  await expect(page.getByText("Use at least 10 characters.")).toBeVisible();
  await expect(page.getByLabel("Code")).toBeFocused();
});

test("too many wrong passwords slow the account down, with how long to wait", async ({ page }) => {
  const email = newEmail();
  await signUp(page, email);
  await page.goto("/login");
  for (let tries = 0; tries < 10; tries += 1) {
    await logIn(page, email, "wrong-password-1");
    await expect(page.getByRole("alert").filter({ hasText: "do not match" })).toBeVisible();
  }
  await logIn(page, email, PASSWORD);
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: /Too many tries\. Please wait \d+ minutes?, then try again\./ }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});
