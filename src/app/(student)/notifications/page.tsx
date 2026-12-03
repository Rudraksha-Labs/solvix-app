import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { parseSearchParams, type RawParams } from "@/lib/entry";
import { getDatabase } from "@/lib/db";
import { notificationsSearch, type NotificationFilter } from "@/lib/forms/notifications";
import { staggerStyle } from "@/lib/motion";
import { listNotifications, unreadCount } from "@/modules/notifications";

import { currentUser } from "../../_server/accounts";
import { MarkAllButton } from "../_components/mark-all-button";
import { NotificationRow } from "../_components/notification-row";
import styles from "../_components/notifications.module.css";
import { showNotification, type ShownNotification } from "../_components/shown-notification";

export const metadata: Metadata = { title: "Notifications · Solvix" };

/** Entrances are staggered for the first few rows; the rest arrive with the last (11.1). */
const STAGGERED = 8;

function BigBell(): ReactNode {
  return (
    <svg className={`${styles["noneBell"] ?? ""} bob`} viewBox="0 0 96 96" aria-hidden="true">
      <path
        d="M22 66V46a26 26 0 0 1 52 0v20l7 9H15z"
        fill="var(--writing)"
        stroke="var(--writing-edge)"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path
        d="M39 81a9 9 0 0 0 18 0z"
        fill="var(--reading)"
        stroke="var(--reading-edge)"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <circle
        cx="48"
        cy="16"
        r="6"
        fill="var(--speaking)"
        stroke="var(--speaking-edge)"
        strokeWidth="4"
      />
      <path
        d="M38 52c3 5 17 5 20 0"
        fill="none"
        stroke="var(--on-m-ink)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle cx="39" cy="42" r="3" fill="var(--on-m-ink)" />
      <circle cx="57" cy="42" r="3" fill="var(--on-m-ink)" />
    </svg>
  );
}

function NothingYet(): ReactNode {
  return (
    <section className={`${styles["none"] ?? ""} enter`} aria-labelledby="none-title">
      <BigBell />
      <h2 id="none-title">Nothing to tell you yet</h2>
      <p>
        When a Marking is ready, a Premium Request is decided or your Monthly Allowance starts
        again, you will see it here.
      </p>
      <Link href="/tests" className={styles["seeAll"]}>
        Open the Tests <ArrowRight aria-hidden="true" strokeWidth={2.4} />
      </Link>
    </section>
  );
}

function CaughtUp(): ReactNode {
  return (
    <section className={`${styles["none"] ?? ""} enter`} aria-labelledby="none-title">
      <BigBell />
      <h2 id="none-title">You are all caught up</h2>
      <p>There is nothing unread. Older notifications are still in the full list.</p>
      <Link href="/notifications" className={styles["seeAll"]}>
        Show all
      </Link>
    </section>
  );
}

function Filters({
  show,
  unread,
}: Readonly<{ show: NotificationFilter; unread: number }>): ReactNode {
  const choices = [
    { value: "all", href: "/notifications", words: "All" },
    {
      value: "unread",
      href: "/notifications?show=unread",
      words: unread > 0 ? `Unread (${String(unread)})` : "Unread",
    },
  ] as const;
  return (
    <nav className={styles["filters"]} aria-label="Show">
      {choices.map((choice) => (
        <Link
          key={choice.value}
          href={choice.href}
          className={styles["filter"]}
          aria-current={show === choice.value ? "true" : undefined}
        >
          {choice.words}
        </Link>
      ))}
    </nav>
  );
}

function List({ items }: Readonly<{ items: readonly ShownNotification[] }>): ReactNode {
  return (
    <ol className={styles["list"]} aria-label="Notifications, newest first">
      {items.map((item, index) => (
        <li key={item.id} className="enter" style={staggerStyle(Math.min(index, STAGGERED))}>
          <NotificationRow item={item} />
        </li>
      ))}
    </ol>
  );
}

type PageData = {
  readonly show: NotificationFilter;
  readonly items: readonly ShownNotification[];
  readonly unread: number;
  /** The Student has any notification at all. */
  readonly any: boolean;
};

async function pageData(studentId: string, show: NotificationFilter): Promise<PageData> {
  const db = getDatabase();
  const [items, unread, first] = await Promise.all([
    listNotifications(db, studentId, { show }),
    unreadCount(db, studentId),
    listNotifications(db, studentId, { limit: 1 }),
  ]);
  const now = new Date();
  return {
    show,
    items: items.map((item) => showNotification(item, now)),
    unread,
    any: first.length > 0,
  };
}

function Body({ data }: Readonly<{ data: PageData }>): ReactNode {
  if (!data.any) return <NothingYet />;
  if (data.items.length === 0) return <CaughtUp />;
  return <List items={data.items} />;
}

/**
 * Notifications (story 49; design system 10.16): everything Solvix has told the Student, newest
 * first, each opening where it points and becoming read; all or only the unread ones (the choice
 * is part of the address); "Mark all as read"; a friendly page when there is nothing.
 */
export default async function NotificationsPage({
  searchParams,
}: Readonly<{ searchParams: Promise<RawParams> }>): Promise<ReactNode> {
  const search = parseSearchParams(notificationsSearch, await searchParams);
  if (!search.ok) notFound();
  const user = await currentUser();
  if (user?.role !== "student") return null;
  const data = await pageData(user.id, search.data.show ?? "all");
  return (
    <section className={styles["page"]} aria-labelledby="page-title">
      <div className={`${styles["intro"] ?? ""} enter`}>
        <h1 id="page-title">Notifications</h1>
        <p>What Solvix has to tell you, newest first. Press one to open it.</p>
      </div>
      {data.any ? (
        <div>
          <div className={styles["tools"]}>
            <Filters show={data.show} unread={data.unread} />
            <MarkAllButton unread={data.unread} />
          </div>
          <p className={styles["countLine"]} role="status">
            {data.unread > 0 ? `${String(data.unread)} unread` : "Everything here is read"}
          </p>
        </div>
      ) : null}
      <Body data={data} />
    </section>
  );
}
