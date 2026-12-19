import type { APIRequestContext, Page } from "@playwright/test";

import { expect, LIGHT_PAPER, test } from "./support/accounts";
import { adminPage, confirmedStudent, newTitle, publishedFerry } from "./support/express";
import {
  CONTROLS,
  contrastProblems,
  focusRing,
  helpButtonCovers,
  layoutProblems,
  motionProblems,
  reachableControls,
  type Problem,
} from "./support/screen-probes";
import { chooseThemeInBrowser } from "./support/theme";

// Ticket 45 (stories 260 to 267; design system DS-2, DS-12, DS-14 to DS-16, DS-19, DS-20, DS-22):
// the screen pass. Every page is opened at every width in light and dark and measured: no
// sideways scroll, no scrollbar that can show, no control under 44 px, no spacing off the --sp-*
// scale, the Help button covering nothing, and text contrast at AA. Then a less-motion pass, a
// keyboard pass and a slow-connection pass. The computer project checks 1440, 1024 and 820 px;
// the phone project 390 and 360. Publishing a Test tells every Student, so this runs with the
// broadcasts.

test.describe.configure({ timeout: 600_000 });

const WIDTHS: Readonly<Record<string, readonly number[]>> = {
  "broadcast-desktop": [1440, 1024, 820],
  "broadcast-phone": [390, 360],
};
const THEMES = ["light", "dark"] as const;

type Addresses = { readonly student: string[]; readonly admin: string[] };

/** A Student who has started and submitted the Test: the Attempt's and the Result's addresses. */
async function studentWithHistory(
  page: Page,
  request: APIRequestContext,
  testId: string,
): Promise<string[]> {
  await confirmedStudent(page, request);
  await page.goto(`/tests/${testId}`);
  await page.getByRole("button", { name: "Start the 5-minute timer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start the test" }).click();
  await expect(page).toHaveURL(/\/attempts\/[0-9a-f-]{36}$/);
  const attempt = new URL(page.url()).pathname;
  await page.getByRole("contentinfo").getByRole("button", { name: "Submit" }).click();
  await page
    .getByRole("dialog", { name: "Submit your answers?" })
    .getByRole("button", { name: "Submit" })
    .click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
  const result = new URL(page.url()).pathname;
  return [attempt, result];
}

const STUDENT_PAGES = [
  "/",
  "/tests",
  "/tests?module=reading",
  "/results",
  "/progress",
  "/notifications",
  "/tiers",
  "/tiers/request",
  "/tickets",
  "/settings",
  "/settings/goal",
];

const ADMIN_PAGES = [
  "/admin",
  "/admin/admins",
  "/admin/consultancies",
  "/admin/links",
  "/admin/marking",
  "/admin/requests",
  "/admin/settings",
  "/admin/students",
  "/admin/support",
  "/admin/tests",
  "/admin/tests/format",
  "/admin/tests/import",
  "/admin/tests/new",
];

const VISITOR_PAGES = ["/signup", "/login", "/forgot-password", "/join-admin"];

/** Open an address and wait for it to be drawn: its heading, and no loading shape. */
async function open(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await expect(page.locator("h1").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);
  await page.evaluate(settled);
}

/**
 * Wait for every entrance to end (a piece measured mid-entrance is still scaled down). Only
 * running, finite animations count: a paused one (a notice's timer stops while the pointer rests
 * on it) never ends, and waiting for it ran the test out of time. Entrances last well under a
 * second, so five seconds is the most this waits.
 */
async function settled(): Promise<void> {
  const entrances = document
    .getAnimations()
    .filter(
      (animation) =>
        animation.playState === "running" &&
        animation.effect?.getComputedTiming().iterations !== Infinity,
    );
  const ended = Promise.all(
    entrances.map(async (animation) => animation.finished.catch(() => undefined)),
  );
  await Promise.race([ended, new Promise((resolve) => setTimeout(resolve, 5000))]);
}

/** Everything wrong with one page at one width and theme, each line naming where. */
async function measure(page: Page, address: string, look: string): Promise<Problem[]> {
  await open(page, address);
  const found = [
    ...(await page.evaluate(layoutProblems, CONTROLS)),
    ...(await page.evaluate(helpButtonCovers)),
    ...(await page.evaluate(contrastProblems)),
  ];
  return found.map((problem) => `${address} (${look}): ${problem}`);
}

/** Every address at every width of this project, in light and dark. */
async function sweep(page: Page, project: string, addresses: readonly string[]) {
  const looks = THEMES.flatMap((theme) =>
    (WIDTHS[project] ?? []).map((width) => ({ theme, width })),
  );
  const problems: Problem[] = [];
  for (const look of looks) {
    await chooseThemeInBrowser(page, look.theme);
    await page.setViewportSize({ width: look.width, height: 900 });
    for (const address of addresses) {
      problems.push(...(await measure(page, address, `${look.theme}, ${String(look.width)} px`)));
    }
  }
  return summarised(problems);
}

/** One line per problem, with the looks it was seen in, so a report stays readable. */
function summarised(problems: readonly Problem[]): Problem[] {
  const looks = new Map<string, string[]>();
  const parsed = problems.map((line) => {
    const [, address = "", look = "", what = ""] = /^(\S+) \((.+?)\): (.*)$/.exec(line) ?? [];
    return { key: `${address}: ${what}`, look };
  });
  for (const one of parsed) looks.set(one.key, [...(looks.get(one.key) ?? []), one.look]);
  return [...looks].map(([key, seen]) => `${key} [${[...new Set(seen)].join("; ")}]`);
}

/** The Student's and the Admin's pages, each swept in its own browser. */
async function sweepBoth(
  pages: { readonly student: Page; readonly admin: Page },
  project: string,
  addresses: Addresses,
): Promise<Problem[]> {
  const student = await sweep(pages.student, project, addresses.student);
  return [...student, ...(await sweep(pages.admin, project, addresses.admin))];
}

test("every Student and admin page fits, is clear of the Help button and has AA contrast, at every width in light and dark", async ({
  page,
  browser,
  baseURL,
  request,
}, info) => {
  const testId = await publishedFerry(browser, baseURL, newTitle());
  const taken = await studentWithHistory(page, request, testId);
  const admin = await adminPage(browser, baseURL);
  const problems = await sweepBoth({ student: page, admin }, info.project.name, {
    student: [...STUDENT_PAGES, `/tests/${testId}`, ...taken.slice(1)],
    admin: [...ADMIN_PAGES, `/admin/tests/${testId}`, `/admin/tests/${testId}/preview`],
  });
  await admin.context().close();
  expect(problems).toEqual([]);
});

test("the sign-up and log-in pages fit and stay light in every theme", async ({ page }, info) => {
  const problems = await sweep(page, info.project.name, VISITOR_PAGES);
  expect(problems).toEqual([]);
  await chooseThemeInBrowser(page, "dark");
  for (const address of ["/signup", "/login"]) {
    await open(page, address);
    const ground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(ground, address).toBe(LIGHT_PAPER);
  }
});

test("with less motion every page is complete and the theme switch has no ripple", async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  const testId = await publishedFerry(browser, baseURL, newTitle());
  const taken = await studentWithHistory(page, request, testId);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const problems: Problem[] = [];
  for (const address of [...STUDENT_PAGES, `/tests/${testId}`, ...taken.slice(1)]) {
    await open(page, address);
    problems.push(...(await page.evaluate(motionProblems)).map((one) => `${address}: ${one}`));
  }
  expect(problems).toEqual([]);
  await page.goto("/");
  await page.getByRole("button", { name: /^Switch to (dark|light) theme$/ }).click();
  const ripples = await page.evaluate(() => document.getAnimations().length);
  expect(ripples).toBe(0);
});

/** Tab through the page: every control is reached, each with a visible ring. */
async function tabsThrough(page: Page, address: string): Promise<Problem[]> {
  await open(page, address);
  const wanted = await page.evaluate(reachableControls);
  const seen: { readonly name: string; readonly ring: boolean }[] = [];
  for (let step = 0; step < wanted.length + 5; step += 1) {
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(focusRing);
    if (focused !== null) seen.push(focused);
  }
  const reached = new Set(seen.map((one) => one.name));
  return [
    ...seen.filter((one) => !one.ring).map((one) => `${address}: no focus ring on ${one.name}`),
    ...wanted
      .filter((name) => !reached.has(name))
      .map((name) => `${address}: never reached ${name}`),
  ];
}

/** The Help panel takes focus, keeps it while Tab is pressed, and gives it back on Escape. */
async function dialogKeepsFocus(page: Page): Promise<void> {
  const help = page.getByRole("button", { name: "Get help or report a problem" });
  await help.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  for (let step = 0; step < 20; step += 1) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(help).toBeFocused();
}

test("the keyboard reaches every control with a visible ring, and a dialog keeps and returns focus", async ({
  page,
  request,
}) => {
  await confirmedStudent(page, request);
  const problems: Problem[] = [];
  for (const address of ["/", "/tests", "/results", "/settings", "/tiers", "/tickets"]) {
    problems.push(...(await tabsThrough(page, address)));
  }
  expect([...new Set(problems)]).toEqual([]);
  await dialogKeepsFocus(page);
});

test("on a slow connection every Student page shows its loading shape before it arrives", async ({
  page,
  request,
}) => {
  await confirmedStudent(page, request);
  await page.route("**/*", async (route) => {
    const slow = route.request().headers()["rsc"] === "1";
    if (slow) await new Promise((done) => setTimeout(done, 1_500));
    await route.continue();
  });
  const nav = page.getByRole("navigation", { name: "Main" });
  for (const name of ["Tests", "Results", "Progress", "Home"]) {
    await nav.getByRole("link", { name, exact: true }).click();
    await expect(page.getByRole("status", { name: "Loading" })).toBeVisible();
    await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0, {
      timeout: 30_000,
    });
  }
});
