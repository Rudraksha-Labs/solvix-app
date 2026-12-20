import type { Page } from "@playwright/test";
import sharp from "sharp";

import { expect } from "./accounts";

/**
 * Payment Methods in the journeys (Payment Methods work, tickets 02 to 05): a sample payment
 * picture, drawn here (a pattern of squares with a name under it, not a real QR code), and an
 * Admin's Settings › Premium with exactly the methods a journey sets.
 */

export async function samplePicture(label: string, rows = 25): Promise<Buffer> {
  const cells = Array.from({ length: rows * rows }, (_, at) =>
    ((at + 1) * 2_654_435_761 + label.length * 97) % 7 < 3
      ? `<rect x="${String(at % rows)}" y="${String(Math.floor(at / rows))}" width="1" height="1"/>`
      : "",
  ).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="492" viewBox="0 0 200 246">
    <rect width="200" height="246" fill="#fff"/>
    <g transform="translate(31 18) scale(5.48)" fill="#1d1a39">${cells}</g>
    <text x="100" y="196" text-anchor="middle" font-size="16" fill="#1d1a39">${label}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export type SampleMethod = { readonly app: string; readonly name: string; readonly steps: string };

async function addMethod(page: Page, method: SampleMethod, place: number): Promise<void> {
  await page.getByRole("button", { name: "Add a payment method" }).click();
  const card = page.getByRole("article", { name: `Payment method ${String(place)}` });
  await card.getByLabel("Payment app").selectOption({ label: method.app });
  await card.getByLabel("Name").fill(method.name);
  await card.getByLabel("Payment picture").setInputFiles({
    name: `${method.app}.png`,
    mimeType: "image/png",
    buffer: await samplePicture(method.name),
  });
  await expect(card.getByRole("img", { name: `Payment picture for ${method.name}` })).toBeVisible();
  await card.getByLabel("How to pay with it").fill(method.steps);
}

/** Opens Settings › Premium. */
export async function openPremium(page: Page): Promise<void> {
  await page.goto("/admin/settings");
  await page.getByRole("button", { name: /^Premium/ }).click();
  await expect(page.getByRole("heading", { name: "Payment methods", exact: true })).toBeVisible();
}

/** Settings › Premium with exactly these methods, saved. */
export async function setPaymentMethods(
  page: Page,
  methods: readonly SampleMethod[],
): Promise<void> {
  await openPremium(page);
  const remove = page.getByRole("button", { name: /^Remove / });
  while ((await remove.count()) > 0) await remove.first().click();
  for (const [index, method] of methods.entries()) await addMethod(page, method, index + 1);
  await page.getByRole("button", { name: "Save Premium" }).click();
  await expect(
    page.locator("[role=status]").getByText("Saved. This is live now.").first(),
  ).toBeVisible();
}

/** The two methods the journeys set, the same in each, so two journeys never disagree. */
export const TWO_METHODS: readonly SampleMethod[] = [
  { app: "eSewa", name: "eSewa", steps: "Open eSewa and tap Scan.\nScan this QR code." },
  {
    app: "Fonepay",
    name: "NIC Asia (Fonepay)",
    steps: "Open your bank's app.\nChoose Fonepay QR.",
  },
];
