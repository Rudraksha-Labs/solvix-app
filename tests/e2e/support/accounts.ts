import { randomInt } from "node:crypto";

import { test as base, expect, type APIRequestContext, type Page } from "@playwright/test";
import { z } from "zod";

/**
 * What the account journeys share (tickets 06 and 07): fresh emails, codes read from the mail
 * catcher, signing up and logging in. Each test is its own visitor, from its own network address
 * (as the Cloudflare Tunnel reports it), so the limits on tries count each test apart.
 */

const MAILPIT = process.env["MAILPIT_URL"] ?? "http://localhost:8026";
export const PASSWORD = "correct-horse-1";
export const LIGHT_PAPER = "rgb(251, 246, 236)";
const OCTET = 254;

/** Mailpit's answers carry many fields; only the ones read here are checked. */
const anyRecord = z.record(z.string(), z.unknown());

export function newEmail(): string {
  return `e2e-${String(Date.now())}-${String(randomInt(1e6))}@example.com`;
}

/** An address from the documentation range, as a visitor's own. */
export function newAddress(): string {
  return `203.0.${String(randomInt(OCTET))}.${String(randomInt(1, OCTET))}`;
}

/**
 * This page as a visitor from its own address. The Partner Code pop-up is skipped whenever it
 * shows, unless the journey is about it ("keep").
 */
export async function asVisitor(
  page: Page,
  address = newAddress(),
  partnerCodeAsk: "skip" | "keep" = "skip",
): Promise<void> {
  await page.setExtraHTTPHeaders({ "cf-connecting-ip": address });
  if (partnerCodeAsk === "skip") await skipPartnerCodeAsk(page);
}

/** The Partner Code pop-up a new Student sees once on arriving in the app (ticket 13). */
export const PARTNER_CODE_ASK = "Did a Consultancy send you?";

/**
 * Skip the Partner Code pop-up whenever it covers this page, as a Student who has no code
 * would: journeys about something else are not stopped by it. Its own journeys turn this off.
 */
export async function skipPartnerCodeAsk(page: Page): Promise<void> {
  const ask = page.getByRole("dialog", { name: PARTNER_CODE_ASK });
  await page.addLocatorHandler(ask, async () => {
    await ask.getByRole("button", { name: "Skip for now" }).click();
  });
}

export const test = base.extend<{ visitor: string; partnerCodeAsk: "skip" | "keep" }>({
  partnerCodeAsk: ["skip", { option: true }],
  visitor: [
    async ({ page, partnerCodeAsk }, use) => {
      const address = newAddress();
      await asVisitor(page, address, partnerCodeAsk);
      await use(address);
    },
    { auto: true },
  ],
});

export { expect };

/** The subjects of the mails sent to this address, newest first. */
export async function subjectsTo(request: APIRequestContext, email: string): Promise<string[]> {
  const response = await request.get(`${MAILPIT}/api/v1/search`, {
    params: { query: `to:"${email}"` },
  });
  const body = anyRecord.parse(await response.json());
  const messages = z.array(anyRecord).parse(body["messages"]);
  return messages.map((message) => z.string().parse(message["Subject"]));
}

/** The code in the newest email to this address whose subject starts so. */
export async function codeFor(
  request: APIRequestContext,
  email: string,
  subject = "Your Solvix code",
): Promise<string> {
  let code = "";
  await expect
    .poll(
      async () => {
        const found = (await subjectsTo(request, email)).find((text) => text.startsWith(subject));
        code = /(\d{6})/.exec(found ?? "")?.[1] ?? "";
        return code;
      },
      { timeout: 30_000 },
    )
    .toMatch(/^\d{6}$/);
  return code;
}

export async function signUp(page: Page, email: string): Promise<void> {
  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Sita Gurung");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await expect(page.getByText("10 characters or more: good")).toBeVisible();
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page).toHaveURL(/\/confirm-email$/);
}

export async function logIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

/**
 * An address with nothing at it sends a Student home ("/"), an Admin to "/admin" and anyone else
 * to "/login" (decision 150). A page that streams behind its loading shape is redirected by the
 * browser after it arrives, so this waits for the address rather than reading the status.
 */
export async function sentTo(page: Page, path: "/" | "/admin" | "/login"): Promise<void> {
  await expect(page).toHaveURL((url) => url.pathname === path, { timeout: 15_000 });
}
