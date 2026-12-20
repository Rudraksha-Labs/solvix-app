import {
  expect as baseExpect,
  type APIRequestContext,
  type Browser,
  type Page,
} from "@playwright/test";

import {
  codeFor,
  expect,
  newAddress,
  newEmail,
  sentTo,
  signUp,
  skipPartnerCodeAsk,
  subjectsTo,
  test,
} from "./support/accounts";
import { ADMIN_SESSION, FIRST_ADMIN, withBase } from "./support/admin";
import {
  givePremium,
  giveTrial,
  retireOldTestAdmins,
  setPricesAndHowToPay,
} from "./support/premium";
import { setPaymentMethods, TWO_METHODS } from "./support/payment";

// Ticket 37 (stories 28 and 150 to 157 and 164; prototype: Premium and Premium Request): a
// Student opens the Tiers page from the Tier badge, compares the Tiers, sends a Premium Request
// for Max with a proof of payment, sees it waiting, the Admins are emailed, and cancels it. A Plus
// Student sees the countdown and sends the upgrade at the difference in price; a Max Student near
// the end sees Renew; a Trial is "Your trial". The proof opens only for its Student. Every width
// fits in light and dark; with less motion nothing moves.

test.describe.configure({ timeout: 120_000 });

const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);
const PROOF = { name: "payment.pdf", mimeType: "application/pdf", buffer: PDF };

const LOOKS = ["light", "dark"].flatMap((theme) =>
  [1440, 1024, 820, 390, 360].map((width) => ({ theme, width })),
);

test.beforeAll(async () => {
  await setPricesAndHowToPay();
  await retireOldTestAdmins();
});

async function confirmedStudent(page: Page, request: APIRequestContext): Promise<string> {
  const email = newEmail();
  await signUp(page, email);
  await page.getByLabel("Code").fill(await codeFor(request, email));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Sita" })).toBeVisible();
  return email;
}

/** No sideways scroll and 44 px targets, in light and dark, at every width. */
async function fits(page: Page): Promise<void> {
  const size = page.viewportSize();
  for (const look of LOOKS) {
    await page.setViewportSize({ width: look.width, height: 900 });
    await expect
      .poll(
        () =>
          page.evaluate((theme) => {
            document.documentElement.dataset["theme"] = theme;
            const boxes = [...document.querySelectorAll("main a, main button, main input")]
              .filter((one) => !(one instanceof HTMLInputElement && one.type === "radio"))
              .map((one) => one.getBoundingClientRect());
            return {
              sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
              small: boxes.filter((box) => box.width > 0 && box.height < 43.5).length,
            };
          }, look.theme),
        { message: `${look.theme} at ${String(look.width)} px` },
      )
      .toEqual({ sideways: false, small: 0 });
  }
  if (size !== null) await page.setViewportSize(size);
}

/**
 * How to pay, with the price line filled in from Tiers, comes before the form on a phone, so a
 * Student pays first; from the two-column width it is on the right of the form (Payment Methods
 * work, decisions 240 and 241).
 */
async function payFirstOnPhone(page: Page): Promise<void> {
  const main = page.getByRole("main");
  const region = main.getByRole("region", { name: "How to pay" });
  await expect(region).toContainText("account 0101");
  await expect(region).toContainText(
    /Pay the price of the Tier you choose: .+ Rs 1,500 a month, .+ Rs 2,500 a month\./,
  );
  const pay = await region.boundingBox();
  const form = await main.getByRole("button", { name: "Send the request" }).boundingBox();
  if (pay === null || form === null) throw new Error("How to pay and the form are both shown");
  if ((page.viewportSize()?.width ?? 0) < 820) baseExpect(pay.y).toBeLessThan(form.y);
  else baseExpect(pay.x).toBeGreaterThan(form.x + form.width);
}

async function sendWithProof(page: Page, button: string): Promise<void> {
  await page.getByLabel("Proof of payment").setInputFiles(PROOF);
  await page.getByRole("button", { name: button }).click();
}

async function adminTold(request: APIRequestContext, subject: string): Promise<void> {
  await expect
    .poll(async () => (await subjectsTo(request, FIRST_ADMIN.email)).includes(subject), {
      timeout: 30_000,
    })
    .toBe(true);
}

/** Another logged-in Student, in a fresh browser from its own address. */
async function otherStudent(
  browser: Browser,
  baseURL: string | undefined,
): Promise<{ readonly page: Page; readonly email: string }> {
  const context = await browser.newContext({
    ...withBase(baseURL),
    extraHTTPHeaders: { "cf-connecting-ip": newAddress() },
  });
  const page = await context.newPage();
  await skipPartnerCodeAsk(page);
  return { page, email: await confirmedStudent(page, context.request) };
}

test("a Basic Student compares the Tiers, sends a request for Max, sees it waiting and cancels it", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  await confirmedStudent(page, request);
  await page.getByRole("link", { name: /^Your Tier: .+\. See Tiers$/ }).click();
  await expect(page).toHaveURL(/\/tiers$/);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Tiers", level: 1 })).toBeVisible();
  await expect(main.getByRole("region", { name: "Basic, your Tier" })).toBeVisible();
  await expect(main.getByRole("region", { name: "Max" })).toContainText("Rs 2,500 a month");
  await expect(main.getByText(/how to pay/i)).toHaveCount(0);
  await fits(page);

  await main.getByRole("link", { name: "Request Max" }).click();
  await expect(page).toHaveURL(/\/tiers\/request\?tier=2$/);
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Max");
  await payFirstOnPhone(page);
  await expect(main.getByRole("radio", { name: /Max/ })).toBeChecked();
  await main.getByRole("button", { name: "Send the request" }).click();
  await expect(main.getByText("Attach the picture or PDF of your payment first.")).toBeVisible();
  await fits(page);

  await main.getByLabel(/Note/).fill("Paid at the bank <b>today</b>");
  await sendWithProof(page, "Send the request");
  await expect(main.getByRole("heading", { name: "Waiting for approval" })).toBeVisible();
  await adminTold(request, "New Premium Request: Max");
  await fits(page);

  const proof = main.getByRole("link", { name: "See your proof" });
  const address = (await proof.getAttribute("href")) ?? "";
  baseExpect((await page.request.get(address, { maxRedirects: 0 })).status()).toBe(303);
  const other = await otherStudent(browser, baseURL);
  baseExpect((await other.page.request.get(address, { maxRedirects: 0 })).status()).toBe(404);
  await other.page.context().close();

  await page.goto("/tiers");
  await expect(main.getByRole("status")).toContainText(
    "Your request for Max is waiting for approval.",
  );
  await main.getByRole("link", { name: "See it" }).click();
  await main.getByRole("button", { name: "Cancel this request" }).click();
  const ask = page.getByRole("dialog", { name: "Cancel this request?" });
  await ask.getByRole("button", { name: "Cancel request" }).click();
  await expect(main.getByRole("heading", { name: "Send your proof of payment" })).toBeVisible();
  await expect(main.getByRole("region", { name: "Earlier requests" })).toContainText("Cancelled");
});

test("a Plus Student sees the countdown and sends the upgrade at the difference", async ({
  page,
  request,
}) => {
  const email = await confirmedStudent(page, request);
  await givePremium(email, 1, 30);
  await page.goto("/tiers");
  const main = page.getByRole("main");
  const plus = main.getByRole("region", { name: "Plus, your Tier" });
  await expect(
    plus.getByRole("group", { name: /^Your Premium Period: \d+ days left/ }),
  ).toBeVisible();
  await expect(main.getByRole("link", { name: "Request Plus" })).toHaveCount(0);
  const max = main.getByRole("region", { name: "Max" });
  await expect(max).toContainText("Rs 2,500 − Rs 1,500 = Rs 1,000");
  await expect(max).toContainText("Your Premium Period keeps its end date");
  await fits(page);

  await max.getByRole("link", { name: "Upgrade to Max" }).click();
  await expect(main.getByText("Upgrade from Plus")).toBeVisible();
  await expect(main.getByRole("radio")).toHaveCount(0);
  await fits(page);
  await sendWithProof(page, "Send the upgrade request");
  await expect(
    main.getByRole("heading", { name: "Your upgrade to Max is waiting for approval" }),
  ).toBeVisible();
  await expect(main).toContainText("Rs 1,000 extra");
});

test("a Max Student near the end is offered Renew, and a Trial is marked as one", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const email = await confirmedStudent(page, request);
  await givePremium(email, 2, 5);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/tiers");
  const main = page.getByRole("main");
  await expect(main.getByRole("region", { name: "Max, your Tier" })).toBeVisible();
  await expect(main.getByRole("link", { name: "Renew Max" })).toHaveAttribute(
    "href",
    "/tiers/request?tier=2",
  );
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);

  const trial = await otherStudent(browser, baseURL);
  await giveTrial(trial.email, 1, 3);
  await trial.page.goto("/tiers");
  const trialMain = trial.page.getByRole("main");
  await expect(trialMain.getByRole("region", { name: "Plus, your trial" })).toContainText(
    "Your trial",
  );
  await expect(trialMain.getByRole("link", { name: "Request Plus" })).toBeVisible();
  await expect(trialMain.getByRole("link", { name: "Request Max" })).toBeVisible();
  await trial.page.context().close();
});

test("the Premium Request page refuses an address it does not know, and the admin side", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  await confirmedStudent(page, request);
  await page.goto("/tiers/request?tier=0");
  await sentTo(page, "/");
  await page.goto("/tiers/request?coupon=1");
  await sentTo(page, "/");

  const visitor = await browser.newContext(withBase(baseURL));
  const visiting = await visitor.newPage();
  await visiting.goto("/tiers/request");
  await expect(visiting).toHaveURL(/\/login\?/);
  await visitor.close();

  const admin = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  const adminPage = await admin.newPage();
  await adminPage.goto("/tiers");
  await expect(adminPage).toHaveURL(/\/admin/);
  await admin.close();
});

/** True when the open pop-up scrolls, or the page under it scrolls sideways. */
async function popupScrolls(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const dialog = document.querySelector<HTMLElement>("[role=dialog]");
    if (dialog === null) return true;
    const inside = [dialog, ...dialog.querySelectorAll<HTMLElement>("*")];
    const box = dialog.getBoundingClientRect();
    return (
      inside.some(
        (one) =>
          one.scrollHeight > one.clientHeight + 1 &&
          ["auto", "scroll"].includes(getComputedStyle(one).overflowY),
      ) ||
      box.bottom > window.innerHeight + 1 ||
      box.top < -1 ||
      document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
  });
}

async function setTwoMethods(browser: Browser, baseURL: string | undefined): Promise<void> {
  const admin = await browser.newContext({ storageState: ADMIN_SESSION, ...withBase(baseURL) });
  await setPaymentMethods(await admin.newPage(), TWO_METHODS);
  await admin.close();
}

/** The pop-up never scrolls on a phone of either size (decision 243). */
async function fitsBothPhones(page: Page): Promise<void> {
  for (const size of [
    { width: 390, height: 844 },
    { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(size);
    await expect
      .poll(() => popupScrolls(page), { message: `${String(size.width)} px` })
      .toBe(false);
  }
}

/** A slow swipe of 70 px to the right on the slides, to the method before. */
async function swipeBack(page: Page): Promise<void> {
  const shown = page.getByRole("tabpanel", { name: "NIC Asia (Fonepay)" });
  const box = await shown.boundingBox();
  if (box === null) throw new Error("the slides are shown");
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 60, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, y, { steps: 5 });
  await page.mouse.move(box.x + 130, y, { steps: 5 });
  await page.mouse.up();
}

test("on a phone a Student pays first: taps the second Payment Method, swipes back and closes the pop-up (Payment Methods, ticket 05)", async ({
  page,
  request,
  browser,
  baseURL,
}, info) => {
  test.skip(info.project.name !== "phone", "the phone's journey");
  await setTwoMethods(browser, baseURL);
  await confirmedStudent(page, request);
  await page.goto("/tiers/request?tier=1");
  await payFirstOnPhone(page);
  const second = page.getByRole("button", { name: "Pay with NIC Asia (Fonepay): see its QR code" });
  await expect(page.getByRole("button", { name: "Pay with eSewa: see its QR code" })).toBeVisible();
  await second.click();
  const pop = page.getByRole("dialog", { name: "Choose how to pay" });
  await expect(pop.getByRole("tab", { name: "NIC Asia (Fonepay)" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(
    pop.getByRole("tabpanel", { name: "NIC Asia (Fonepay)" }).getByRole("img"),
  ).toBeVisible();
  await expect(pop.getByRole("tabpanel", { name: "NIC Asia (Fonepay)" })).toContainText(
    "Choose Fonepay QR.",
  );
  await fitsBothPhones(page);
  await swipeBack(page);
  await expect(pop.getByRole("tab", { name: "eSewa" })).toHaveAttribute("aria-selected", "true");
  await expect(pop.getByRole("tabpanel", { name: "eSewa" })).toContainText("Scan this QR code.");
  await pop.getByRole("button", { name: "Close" }).click();
  await expect(pop).toBeHidden();
  await expect(second).toBeFocused();
});
