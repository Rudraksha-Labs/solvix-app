import {
  ArrowRight,
  CircleCheck,
  Clock,
  Inbox,
  LifeBuoy,
  Link2,
  PenLine,
  Volume2,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/form/button";

import styles from "./overview.module.css";
import { CALM_LINE, figureLabel, type Figure, type TodayIcon, type TodayItem } from "./words";

/**
 * The admin Overview's two parts (ticket 43; decision 128; design system 13.2; prototype: Admin,
 * Overview): one row of figures (2 a row on a phone, 4 from 700 px, 7 from 1100 px), each a link
 * to its list with an arrow (the Students ones to the list filtered: With Premium, On a Trial),
 * all drawn alike, one that needs an Admin said so in its spoken name; then
 * "Needs you today", each row an icon, what it is and one button, or a calm line. Nothing else.
 */

const ICONS: Readonly<Record<TodayIcon, LucideIcon>> = {
  requests: Inbox,
  links: Link2,
  marking: PenLine,
  recording: Volume2,
  ending: Clock,
  support: LifeBuoy,
};

function FigureTile({ figure }: Readonly<{ figure: Figure }>): ReactNode {
  const on = figure.needs && figure.value > 0;
  return (
    <Link
      href={figure.href}
      className={styles["figure"]}
      data-needs={on ? "true" : undefined}
      aria-label={figureLabel(figure)}
    >
      <b>{figure.value.toLocaleString("en-GB")}</b>
      <span>{figure.label}</span>
      <ArrowRight aria-hidden="true" strokeWidth={2.2} />
    </Link>
  );
}

export function OverviewFigures({ figures }: Readonly<{ figures: readonly Figure[] }>): ReactNode {
  return (
    <section aria-labelledby="ov-figs">
      <h2 id="ov-figs" className="sr-only">
        Figures
      </h2>
      <ul className={styles["figures"]}>
        {figures.map((figure) => (
          <li key={figure.label}>
            <FigureTile figure={figure} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function TodayRow({ item }: Readonly<{ item: TodayItem }>): ReactNode {
  const Icon = ICONS[item.icon];
  return (
    <li className={styles["row"]}>
      <span className={styles["icon"]} aria-hidden="true">
        <Icon strokeWidth={2.2} />
      </span>
      <span className={styles["words"]}>
        <b>{item.title}</b>
        <span>{item.line}</span>
      </span>
      <ButtonLink
        href={item.href}
        variant="ghost"
        small
        className={styles["go"]}
        aria-label={`${item.go}: ${item.title}`}
      >
        {item.go}
        <ArrowRight aria-hidden="true" strokeWidth={2.2} />
      </ButtonLink>
    </li>
  );
}

export function NeedsToday({ items }: Readonly<{ items: readonly TodayItem[] }>): ReactNode {
  return (
    <section className={styles["today"]} aria-labelledby="ov-todo">
      <h2 id="ov-todo">Needs you today</h2>
      {items.length === 0 ? (
        <p className={styles["calm"]}>
          <CircleCheck aria-hidden="true" strokeWidth={2.4} />
          {CALM_LINE}
        </p>
      ) : (
        <ol className={styles["list"]}>
          {items.map((item) => (
            <TodayRow key={item.icon} item={item} />
          ))}
        </ol>
      )}
    </section>
  );
}
