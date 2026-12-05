"use client";

import { CircleCheck, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import styles from "./banner.module.css";
import type { BannerShown } from "./words";

/**
 * The banner of a decided Premium Request (story 51; design system 10.22): on the first Student
 * page loaded after the decision, approved on the ok ground with a tick, refused on the warning
 * ground with a warning sign (DS-4: never colour alone), a link to act and "Dismiss". It is
 * recorded seen as soon as it is shown, and it goes when the Student dismisses it or leaves the
 * page, never to come back; the notification stays in the list.
 */
/** Records the banner seen once it is shown; it is open until dismissed or the page is left. */
function useOnce(requestId: string, seen: (input: { requestId: string }) => Promise<unknown>) {
  const [open, setOpen] = useState(true);
  const pathname = usePathname();
  const [first] = useState(pathname);
  const recorded = useRef(false);
  useEffect(() => {
    if (recorded.current) return;
    recorded.current = true;
    void seen({ requestId }).catch(() => undefined);
  }, [seen, requestId]);
  return {
    visible: open && pathname === first,
    dismiss: (): void => {
      setOpen(false);
    },
  };
}

export function RequestBanner({
  shown,
  seen,
}: Readonly<{
  shown: BannerShown;
  seen: (input: { requestId: string }) => Promise<unknown>;
}>): ReactNode {
  const once = useOnce(shown.requestId, seen);
  if (!once.visible) return null;
  const Icon = shown.approved ? CircleCheck : TriangleAlert;
  return (
    <div className={styles["banner"]} data-kind={shown.approved ? "ok" : "no"} role="status">
      <Icon aria-hidden="true" strokeWidth={2.4} />
      <div className={styles["body"]}>
        <span>
          <b>{shown.title}</b> {shown.text}
        </span>
        <Link href={shown.go.href} className={styles["go"]}>
          {shown.go.label}
        </Link>
      </div>
      <button type="button" className={styles["close"]} aria-label="Dismiss" onClick={once.dismiss}>
        <X aria-hidden="true" strokeWidth={3} />
      </button>
    </div>
  );
}
