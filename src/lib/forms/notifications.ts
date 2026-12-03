import { z } from "zod";

/**
 * Notifications (ticket 11; stories 48 to 50): the kinds Solvix tells a Student about, and the
 * schemas that check a notification before it is stored and what the Student's pages send. Safe
 * to import in the browser.
 */

/**
 * Every kind of notification (story 50). Each later ticket writes its own: Marking ready (31),
 * a band changed by an Admin (32), a Premium Request decided (38), the Premium Period ending
 * (39), a Consultancy Link sent or decided (15), a Trial ended (15), new Tests published (18), a
 * support ticket replied to, taken up or resolved (41), and the Monthly Allowance starting again
 * (this ticket).
 */
export const NOTIFICATION_KINDS = [
  "allowance",
  "marking",
  "band",
  "request",
  "premium-ending",
  "link",
  "trial",
  "tests",
  "support",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** The kind's name, shown before the time on each notification (prototype: Notifications). */
export const NOTIFICATION_KIND_WORDS: Readonly<Record<NotificationKind, string>> = {
  allowance: "Monthly Allowance",
  marking: "Marking",
  band: "Band Score",
  request: "Premium Request",
  "premium-ending": "Premium Period",
  link: "Consultancy",
  trial: "Trial",
  tests: "Tests",
  support: "Support",
};

export const TITLE_MAX = 120;
export const TEXT_MAX = 300;
export const LINK_MAX = 200;
export const ONCE_KEY_MAX = 120;

/** No control characters or markup in what a notification says: it is plain words. */
const PLAIN = /^[^<>\p{Cc}]*$/u;

function plainText(max: number) {
  return z.string().trim().min(1).max(max).regex(PLAIN);
}

/**
 * Where a notification points: a page of Solvix itself, never another site ("/results/…",
 * not "//elsewhere" or "https://…"), so opening one can never lead out of Solvix.
 */
export const internalPath = z
  .string()
  .max(LINK_MAX)
  .regex(/^\/(?![/\\])[\w\-./?=&%#]*$/);

/** One notification as a module asks for it to be written. */
export const notificationSchema = z.strictObject({
  kind: z.enum(NOTIFICATION_KINDS),
  title: plainText(TITLE_MAX),
  text: plainText(TEXT_MAX),
  link: internalPath,
  /**
   * Set when the same news must never be written twice for one Student (the month's "started
   * again", a reminder sent once): a second notification with the same key is not written.
   */
  onceKey: z
    .string()
    .max(ONCE_KEY_MAX)
    .regex(/^[\w\-:.]+$/)
    .optional(),
});
export type NotificationInput = z.input<typeof notificationSchema>;

/** Opening one notification (the page's rows and the bell's panel). */
export const openNotificationInput = z.strictObject({ id: z.uuid() });

/** "Mark all as read" sends nothing. */
export const markAllInput = z.strictObject({});

/** The page's filter, part of its address: everything, or only the unread ones. */
export const NOTIFICATION_FILTERS = ["all", "unread"] as const;
export type NotificationFilter = (typeof NOTIFICATION_FILTERS)[number];
export const notificationsSearch = z.strictObject({
  show: z.enum(NOTIFICATION_FILTERS).optional(),
});
