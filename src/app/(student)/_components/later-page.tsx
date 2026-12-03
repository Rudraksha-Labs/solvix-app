import type { ReactNode } from "react";

import { ComingSoon } from "@/components/ui/coming-soon";
import { staggerStyle } from "@/lib/motion";

import styles from "./later-page.module.css";

/**
 * A Student page that a later ticket fills (ticket 09): its title, the "Coming soon" label used
 * for every planned feature (story 267, decision 130) and one kind line.
 */
export function LaterPage({ title, line }: Readonly<{ title: string; line: string }>): ReactNode {
  return (
    <section className={styles["page"]} aria-labelledby="page-title">
      <div className={`${styles["head"] ?? ""} enter`}>
        <h1 id="page-title">{title}</h1>
        <ComingSoon />
      </div>
      <p className={`${styles["line"] ?? ""} enter`} style={staggerStyle(1)}>
        {line}
      </p>
    </section>
  );
}
