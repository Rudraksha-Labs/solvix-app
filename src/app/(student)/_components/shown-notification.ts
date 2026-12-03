import type { NotificationKind } from "@/lib/forms/notifications";
import { whenWords } from "@/lib/time";
import type { Notification } from "@/modules/notifications";

/** A notification as the Student's browser receives it: words only, the time already in words. */
export type ShownNotification = {
  readonly id: string;
  readonly kind: NotificationKind;
  readonly title: string;
  readonly text: string;
  readonly link: string;
  /** "Today, 11:05", in Nepal time (decision 55). */
  readonly when: string;
  /** The moment itself, for the <time> element. */
  readonly at: string;
  readonly unread: boolean;
};

export function showNotification(item: Notification, now: Date): ShownNotification {
  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    text: item.text,
    link: item.link,
    when: whenWords(item.createdAt, now),
    at: item.createdAt.toISOString(),
    unread: item.readAt === null,
  };
}
