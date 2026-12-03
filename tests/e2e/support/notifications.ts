import { expect, type Locator, type Page } from "@playwright/test";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { connectDatabase } from "@/lib/db";
import { sendJob, startQueue } from "@/lib/jobs";
import { createLogger, newCorrelationId } from "@/lib/logger";
import { ALLOWANCE_RESTARTED, notify, type NotificationInput } from "@/modules/notifications";

const DATABASE_URL =
  process.env["E2E_DATABASE_URL"] ?? "postgres://solvix:solvix@localhost:5433/solvix";

const idRow = z.strictObject({ id: z.uuid() });

/**
 * Tell one Student something, as a module would, found by their email. Unlike the monthly job it
 * reaches no one else, so tests running side by side never see each other's news.
 */
export async function notifyStudent(email: string, input: NotificationInput): Promise<void> {
  const connection = connectDatabase(DATABASE_URL, 1);
  try {
    const found = await connection.db.execute(sql`select id from users where email = ${email}`);
    const { id } = idRow.parse(found.rows[0]);
    const result = await notify(connection.db, id, input);
    if (!result.ok) throw new Error("the notification was refused");
  } finally {
    await connection.close();
  }
}

/**
 * Queue one run of the monthly job on the local stack, as the first of the month would (ticket
 * 11): the worker tells every Student their Monthly Allowance has started again. Safe to run
 * twice: a Student who was told this month is not told again. It reaches every Student on the
 * stack, so only the serial group in notifications.spec.ts uses it, and no other test may expect
 * a new Student to have no notifications.
 */
export async function runAllowanceRestarted(): Promise<void> {
  const logger = createLogger({ source: "app", level: "error" });
  const queue = await startQueue({ databaseUrl: DATABASE_URL, logger });
  try {
    await sendJob(queue, ALLOWANCE_RESTARTED, {}, newCorrelationId());
  } finally {
    await queue.stop({ graceful: false, wait: true });
  }
}

/** The bell at this width: the link on a phone, the panel's button on a computer. */
export function theBell(page: Page): Locator {
  return page
    .getByRole("banner")
    .getByLabel(/^Notifications, \d+ unread$|^Notifications, none unread$/)
    .filter({ visible: true });
}

/** Open the Notifications page with the bell: straight there on a phone, by "See all" on a computer. */
export async function openNotificationsPage(page: Page): Promise<void> {
  await theBell(page).click();
  const seeAll = page.getByRole("link", { name: "See all" });
  if (await seeAll.isVisible()) await seeAll.click();
  await expect(page.getByRole("heading", { name: "Notifications", level: 1 })).toBeVisible();
}
