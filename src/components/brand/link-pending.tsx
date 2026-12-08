"use client";

import { useLinkStatus } from "next/link";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import styles from "./link-pending.module.css";
import { MarkLoader } from "./solvix-mark";

/**
 * Switching a tab (the Module tabs of Tests, Results and the Question Bank, and the Question
 * Bank's selects): while the page it opens is on its way, the Solvix loader shows at once over the
 * section below the tabs only; the header and the tabs stay as they are (owner, 8 December 2026,
 * decisions 192 and 194). A PendingArea holds the tabs and the section; whatever is switching
 * reports to it, and its PendingSection shows the loader.
 */

type Report = (change: 1 | -1) => void;

const Pending = createContext<{ readonly count: number; readonly report: Report }>({
  count: 0,
  report: () => undefined,
});

function countTo(setCount: (change: (now: number) => number) => void): Report {
  return (change) => {
    setCount((now) => Math.max(0, now + change));
  };
}

export function PendingArea({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  const [count, setCount] = useState(0);
  const [report] = useState(() => countTo(setCount));
  return <Pending.Provider value={{ count, report }}>{children}</Pending.Provider>;
}

/** Tells the area it is switching while `busy` is true (a select's transition, say). */
export function useReportPending(busy: boolean): void {
  const { report } = useContext(Pending);
  useEffect(() => {
    if (!busy) return undefined;
    report(1);
    return () => {
      report(-1);
    };
  }, [busy, report]);
}

/** Inside a tab's link: tells the area while the link's page is on its way. */
export function LinkPending(): ReactNode {
  useReportPending(useLinkStatus().pending);
  return null;
}

/** The section below the tabs: the loader covers it while anything in the area is switching. */
export function PendingSection({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  const shown = useContext(Pending).count > 0;
  return (
    <div
      data-pending-section=""
      className={styles["section"]}
      aria-busy={shown ? "true" : undefined}
    >
      {children}
      {shown ? <MarkLoader section /> : null}
    </div>
  );
}
