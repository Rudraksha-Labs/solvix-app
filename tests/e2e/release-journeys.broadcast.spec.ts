import { expect, subjectsTo, test } from "./support/accounts";
import { importAndOpenTest } from "./support/admin";
import {
  adminPage,
  answerAndSubmit,
  confirmedStudent,
  expressZip,
  newTitle,
  publish,
  takeFromStartPage,
} from "./support/express";
import { givePremium, movePremiumPastItsEnd, runPremiumEndings } from "./support/premium";
import { readingCard } from "./support/tests-page";

// Ticket 45 (stories 260 to 267; every journey in the PRD): the Release 1 journeys that the
// tickets before it proved only in parts, run here end to end at 1440 and 390 px. The others
// named by the ticket are already whole journeys in their own specs (see progress.txt, ticket 45):
// sign up to the Trial's end (consultancy-links), Listening with an audio file (listening),
// Writing with its Marking (writing), Premium Request to Upgrade (premium-activation), an
// allowance changed (admin-settings), a flagged band changed (ai-marking) and a problem reported
// and resolved (admin-support). Publishing tells every Student, so these run with the broadcasts.

test.describe.configure({ timeout: 240_000 });

test("a Student finds a Reading Express Mock by its Module, takes it, retakes it and sees the comparison", async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  const title = newTitle();
  const admin = await adminPage(browser, baseURL);
  await importAndOpenTest(admin, "ferry.zip", expressZip(title));
  await publish(admin);
  await admin.context().close();

  await confirmedStudent(page, request);
  await page.goto("/tests");
  await page
    .getByRole("navigation", { name: "Show Tests for" })
    .getByRole("link", { name: "Reading" })
    .click();
  await expect(page).toHaveURL(/\/tests\?module=reading$/);
  await (await readingCard(page, "Express Mocks", title)).click();
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();

  await takeFromStartPage(page, /^Start the 5-minute timer$/, 1);
  const main = page.getByRole("main");
  await expect(main.getByLabel("1 of 3 correct")).toBeVisible();
  await expect(main.getByText("The river lane").first()).toBeVisible();

  await page.goto("/tests?module=reading");
  await (await readingCard(page, "Express Mocks", title)).click();
  await takeFromStartPage(page, /^Take it again/, 3);
  await expect(main.getByRole("region", { name: "Compared with last time" })).toContainText(
    "You improved: 1 of 3 last time",
  );
  await expect(main.getByRole("link", { name: "Take this Test again" })).toBeVisible();
});

test("an Admin imports a Test folder, previews it as a Student, publishes it, and a Student finds it", async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  const title = newTitle();
  const admin = await adminPage(browser, baseURL);
  await importAndOpenTest(admin, "ferry.zip", expressZip(title));
  await expect(admin.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  await expect(admin.getByText("Draft", { exact: true }).first()).toBeVisible();
  const testPage = new URL(admin.url()).pathname;

  await admin.getByRole("main").getByRole("link", { name: "Preview" }).click();
  await expect(admin).toHaveURL(/\/preview$/);
  await expect(admin.getByText(/Nothing is kept/)).toBeVisible();
  await admin.getByRole("button", { name: "Start the preview" }).click();
  await expect(admin.getByText(`Preview: ${title}`)).toBeVisible();
  await answerAndSubmit(admin, 2);
  await expect(
    admin.getByText(/^Preview: the Result as a .+ Student sees it\. Nothing was kept\.$/),
  ).toBeVisible();
  await admin.goto(testPage);
  await expect(admin.getByText("Draft", { exact: true }).first()).toBeVisible();
  await publish(admin);
  await admin.context().close();

  await confirmedStudent(page, request);
  await page.goto("/tests?module=reading");
  await expect(await readingCard(page, "Express Mocks", title)).toContainText("New");
  await page.goto("/results");
  await expect(page.getByRole("main").getByText(title)).toHaveCount(0);
});

test("a Premium Period ends: the Student is on the free Tier at once, is emailed, and no Premium Period shows", async ({
  page,
  request,
}) => {
  const email = await confirmedStudent(page, request);
  await givePremium(email, 1, 30);
  await page.reload();
  const badge = page.getByRole("link", { name: /^Your Tier: .+\. See Tiers$/ });
  const label = (await badge.first().getAttribute("aria-label")) ?? "";
  const paidName = /^Your Tier: (.+)\. See Tiers$/.exec(label)?.[1] ?? "";
  expect(paidName).not.toBe("");
  await page.goto("/tests?module=reading");
  await expect(page.getByRole("link", { name: /Module Mock, locked/ })).toHaveCount(0);

  await movePremiumPastItsEnd(email);
  await page.goto("/");
  await expect(badge.first()).toBeVisible();
  await expect(badge.first()).not.toHaveAccessibleName(`Your Tier: ${paidName}. See Tiers`);
  await runPremiumEndings();
  await expect
    .poll(async () => subjectsTo(request, email), { timeout: 60_000 })
    .toContain(`Your ${paidName} Premium Period has ended`);
  await page.goto("/settings/tier");
  await expect(page.getByRole("region", { name: "Tier" })).not.toContainText(
    "Your Premium Period ends on",
  );
});
