/**
 * The Notifications module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: What Solvix tells a Student; the once-only banner.
 *
 * Interface, in words: Notify one Student, or many, in one call (a once-key keeps news from
 * being written twice); the unread count; the list, newest first, or only the unread; the latest
 * few; mark one read, or all. Built so far (ticket 11): all of these, and the monthly job that
 * tells every Student their Monthly Allowance has started again. The banner for a decided
 * Premium Request is ticket 38's (the frame holds its place). Ticket 41: marking read the news
 * of one kind that points to one page (`markReadWhere`, opening a support ticket).
 *
 * Its tables live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export {
  LIST_LENGTH,
  latestNotifications,
  listNotifications,
  markAllRead,
  markRead,
  markReadWhere,
  notify,
  notifyMany,
  unreadCount,
} from "./notifications";
export {
  ALLOWANCE_RESTARTED,
  ALLOWANCE_RESTARTED_CRON,
  ALLOWANCE_RESTARTED_TIME_ZONE,
  allowanceRestartedJob,
} from "./allowance-job";
export type { AllowanceRestartedDeps } from "./allowance-job";
export type { Notification, NotifyManyResult, NotifyResult } from "./notifications";
export type { NotificationInput, NotificationKind } from "@/lib/forms/notifications";
