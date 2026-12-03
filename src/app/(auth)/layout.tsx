import type { ReactNode } from "react";

import { ModuleChip } from "@/components/brand/module-chip";
import { MODULES } from "@/components/brand/module-glyph";
import { SolvixMark } from "@/components/brand/solvix-mark";
import { Stamp } from "@/components/brand/stamp";

import styles from "./auth.module.css";

/**
 * The frame of the sign-up, confirm and log-in pages (prototype: Sign up; stories 2 and 45).
 * Always light, whatever the person or their device chose, and with no light and dark switch
 * (decision 117): data-always-light keeps the whole page on the light values. The ink panel
 * carries the Solvix mark and the four shapes that match it (decision 119).
 */
export default function AuthLayout({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  return (
    <div data-theme="light" data-always-light="" data-frame="auth" className={styles["page"]}>
      <section className={styles["hero"]} aria-label="Solvix">
        <SolvixMark onDark />
        <p className={styles["line"]}>
          Mock tests you will <em>want</em> to take again.
        </p>
        <p className={styles["intro"]}>
          Timed IELTS mocks for Reading, Listening and Writing. See how you would score today, then
          come back and beat it.
        </p>
        <div className={styles["board"]} aria-hidden="true">
          {MODULES.map((module) => (
            <ModuleChip key={module} module={module} drop />
          ))}
          <span className={styles["stamp"]}>
            <Stamp value="7.0" label="estimate" module="writing" small />
          </span>
        </div>
      </section>
      <main className={styles["form"]}>{children}</main>
    </div>
  );
}
