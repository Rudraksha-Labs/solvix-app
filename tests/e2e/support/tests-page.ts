import type { Locator, Page } from "@playwright/test";

import { expect } from "./accounts";

export type BoxKind = "Express Mocks" | "Module Mocks";

const BOX: Readonly<Record<BoxKind, RegExp>> = {
  "Express Mocks": /Express Mocks/,
  "Module Mocks": /Module Mocks/,
};

export type PageModule = "Reading" | "Listening" | "Writing";

/**
 * A Test's card under one Module's filter (decision 186): in its box when the box shows it, else
 * found by "Show all" and a search for its title in the pop-up. The page is the Tests page under
 * that Module's filter. The card's link is named by its title, or by `name` when it says more
 * ("…, Module Mock, locked").
 */
export async function testCard(
  page: Page,
  where: { readonly module: PageModule; readonly kind: BoxKind },
  title: string,
  name: string = title,
): Promise<Locator> {
  const box = page.getByRole("region", { name: BOX[where.kind] });
  await expect(box).toBeVisible();
  const inBox = box.getByRole("link", { name });
  const named = `${where.module} ${where.kind}`;
  const showAll = box.getByRole("link", { name: `Show all: ${named}` });
  if ((await inBox.count()) > 0 || (await showAll.count()) === 0) return inBox;
  await showAll.click();
  return searched(page, named, { title, name });
}

/** Search the open "Show all" pop-up for a title; answers its one card. */
async function searched(
  page: Page,
  named: string,
  card: { readonly title: string; readonly name: string },
): Promise<Locator> {
  await expect(page).toHaveURL(/[?&]show=/);
  const dialog = page.getByRole("dialog", { name: named });
  await dialog.getByRole("searchbox", { name: "Search by title" }).fill(card.title);
  await expect(page).toHaveURL(/[?&]q=/);
  const found = dialog.getByRole("link", { name: card.name });
  await expect(found).toHaveCount(1);
  return found;
}

/** A Test's card under the Reading filter. */
export function readingCard(
  page: Page,
  kind: BoxKind,
  title: string,
  name: string = title,
): Promise<Locator> {
  return testCard(page, { module: "Reading", kind }, title, name);
}
