"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition, type MouseEvent, type ReactNode } from "react";

import { NOTIFICATION_KIND_WORDS } from "@/lib/forms/notifications";

import { openNotification } from "../notifications/actions";
import { kindColour, NotificationMark } from "./notification-mark";
import styles from "./notifications.module.css";
import type { ShownNotification } from "./shown-notification";

/** A press meant for a new tab or window: the link is left alone. */
function forElsewhere(event: MouseEvent): boolean {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
}

/** The row's words: the "New" tag on an unread one, the kind and when, the title and the text. */
function Words({ item }: Readonly<{ item: ShownNotification }>): ReactNode {
  return (
    <span className={styles["body"]}>
      <span className={styles["head"]}>
        {item.unread ? (
          <span className={styles["new"]}>
            <i aria-hidden="true" />
            New<span className="sr-only">, unread</span>
          </span>
        ) : null}
        <span className={styles["when"]}>
          {NOTIFICATION_KIND_WORDS[item.kind]} · <time dateTime={item.at}>{item.when}</time>
        </span>
      </span>
      <b className={styles["title"]}>{item.title}</b>
      <span className={styles["text"]}>{item.text}</span>
    </span>
  );
}

/**
 * One notification (story 49; design system 10.16): a piece pressed to open where it points,
 * which marks it read first. Unread ones are raised with a thick edge in their kind's colour and
 * the "New" tag; read ones lie flat and dashed, so colour never stands alone.
 */
export function NotificationRow({
  item,
  compact = false,
}: Readonly<{ item: ShownNotification; compact?: boolean }>): ReactNode {
  const router = useRouter();
  const [, start] = useTransition();
  const open = (event: MouseEvent<HTMLAnchorElement>): void => {
    if (forElsewhere(event)) return;
    event.preventDefault();
    start(async () => {
      await openNotification({ id: item.id });
      router.push(item.link);
    });
  };
  return (
    <Link
      href={item.link}
      onClick={open}
      className={styles["row"]}
      data-read={item.unread ? "false" : "true"}
      data-compact={compact ? "true" : undefined}
      data-m={kindColour(item.kind)}
    >
      <NotificationMark kind={item.kind} />
      <Words item={item} />
      <ChevronRight aria-hidden="true" strokeWidth={3} className={styles["chev"]} />
    </Link>
  );
}
