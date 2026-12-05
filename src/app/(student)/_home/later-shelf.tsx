import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { ModuleGlyph, type Module } from "@/components/brand/module-glyph";
import { ComingSoon } from "@/components/ui/coming-soon";

import styles from "./home.module.css";
import { HOME } from "./words";

/**
 * Where missions, the streak and badges will live (story 41; decision 130; prototype: Home
 * `.shelf`): a dashed shelf marked "Coming soon" with the shared label, holding a still preview.
 * Nothing on it is the Student's own and nothing counts yet (Release 5).
 */

const DAYS = ["M", "T", "W", "T", "F", "S", "S"] as const;
const STREAK = 6;
const MISSIONS = [
  { title: "Finish one Express Mock", reward: "+30 XP", done: true },
  { title: "Review the mistakes in your last Reading test", reward: "+40 XP", done: false },
  { title: "Write a Task 1 overview", reward: "+50 XP", done: false },
] as const;
const BADGES: readonly { readonly name: string; readonly module: Module }[] = [
  { name: "First test", module: "listening" },
  { name: "Band 7 in Reading", module: "reading" },
  { name: "Three days in a row", module: "speaking" },
];

function Streak(): ReactNode {
  return (
    <div className={styles["shelfpiece"]} data-streak="">
      <div className={styles["streakhead"]}>
        <span className={styles["streakn"]}>{STREAK}</span>
        <span>
          <b>days in a row</b>
          <small>Your streak</small>
        </span>
      </div>
      <div className={styles["days"]} aria-hidden="true">
        {DAYS.map((day, index) => (
          <i key={`${day}-${String(index)}`} data-no={index < STREAK ? undefined : ""}>
            {day}
          </i>
        ))}
      </div>
    </div>
  );
}

function Missions(): ReactNode {
  return (
    <div className={styles["shelfpiece"]}>
      <b>Today&rsquo;s Missions</b>
      <ul className={styles["missions"]}>
        {MISSIONS.map((mission) => (
          <li key={mission.title} data-done={mission.done ? "" : undefined}>
            <span className={styles["box"]}>
              {mission.done ? <Check aria-hidden="true" /> : null}
            </span>
            <span>
              {mission.title}
              {mission.done ? <span className="sr-only"> (done)</span> : null}
            </span>
            <span className={styles["xp"]}>{mission.reward}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Badges(): ReactNode {
  return (
    <div className={styles["shelfpiece"]}>
      <b>Badges</b>
      <ul className={styles["badges"]}>
        {BADGES.map((badge) => (
          <li key={badge.name}>
            <span
              className={`${styles["badge"] ?? ""} hop-on-hover`}
              data-m={badge.module}
              aria-hidden="true"
            >
              <ModuleGlyph module={badge.module} />
            </span>
            {badge.name}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LaterShelf(): ReactNode {
  return (
    <section className={styles["shelf"]} aria-labelledby="h-later">
      <div className={styles["shelfhead"]}>
        <h2 id="h-later">{HOME.shelf}</h2>
        <ComingSoon />
      </div>
      <p>{HOME.shelfLine}</p>
      <div className={styles["shelfgrid"]}>
        <Streak />
        <Missions />
        <Badges />
      </div>
    </section>
  );
}
