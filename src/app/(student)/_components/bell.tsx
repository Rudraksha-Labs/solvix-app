"use client";

import { Bell as BellIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type ReactNode } from "react";

import { useClosingMenu } from "@/components/nav/use-closing-menu";

import { NotificationRow } from "./notification-row";
import styles from "./notifications.module.css";
import type { ShownNotification } from "./shown-notification";

const COUNT_SHOWN_UP_TO = 9;

function labelFor(unread: number): string {
  return `Notifications, ${unread > 0 ? `${String(unread)} unread` : "none unread"}`;
}

function Face({ unread }: Readonly<{ unread: number }>): ReactNode {
  return (
    <>
      <BellIcon aria-hidden="true" strokeWidth={2.4} />
      {unread > 0 ? (
        <b className={styles["count"]} aria-hidden="true">
          {unread > COUNT_SHOWN_UP_TO ? `${String(COUNT_SHOWN_UP_TO)}+` : unread}
        </b>
      ) : null}
    </>
  );
}

function Panel({ latest }: Readonly<{ latest: readonly ShownNotification[] }>): ReactNode {
  return (
    <section className={styles["panel"]} aria-labelledby="bell-panel-title">
      <h2 id="bell-panel-title" className={styles["panelTitle"]}>
        Latest notifications
      </h2>
      {latest.length === 0 ? (
        <p className={styles["panelNone"]}>Nothing to tell you yet.</p>
      ) : (
        <ol className={styles["panelList"]}>
          {latest.map((item) => (
            <li key={item.id}>
              <NotificationRow item={item} compact />
            </li>
          ))}
        </ol>
      )}
      <Link href="/notifications" className={styles["seeAll"]}>
        See all
      </Link>
    </section>
  );
}

/**
 * The bell beside the Tier badge (story 48; design system 10.16): the unread count on its
 * corner, absent at zero, "9+" above nine, and in its label. On a phone it opens the
 * Notifications page; on a computer a small panel with the latest few and "See all". On the
 * Notifications page itself it is the page's sunk link.
 */
export function Bell({
  unread,
  latest,
}: Readonly<{ unread: number; latest: readonly ShownNotification[] }>): ReactNode {
  const here = usePathname() === "/notifications";
  const box = useRef<HTMLDetailsElement>(null);
  useClosingMenu(box);
  const label = labelFor(unread);
  return (
    <span className={styles["bellPlace"]}>
      <Link
        href="/notifications"
        className={styles["bell"]}
        data-only={here ? "true" : undefined}
        aria-label={label}
        title={label}
        aria-current={here ? "page" : undefined}
      >
        <Face unread={unread} />
      </Link>
      {here ? null : (
        <details className={styles["bellMenu"]} ref={box}>
          <summary className={styles["bell"]} aria-label={label} title={label}>
            <Face unread={unread} />
          </summary>
          <Panel latest={latest} />
        </details>
      )}
    </span>
  );
}
