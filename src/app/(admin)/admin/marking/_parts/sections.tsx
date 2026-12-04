import { Settings } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import type { MarkingMonth } from "@/modules/marking";

import { ConnectionTest } from "../../settings/connection-test";
import styles from "./marking.module.css";
import type { ProviderShown } from "./shown";
import { AI_MARKING, monthFigures } from "./words";

/** A card of the page: its heading, then what is in it (13.2: one level of box). */
export function Card({
  id,
  title,
  line,
  children,
}: Readonly<{ id: string; title: string; line?: string; children: ReactNode }>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {line === undefined ? null : <p className={styles["line"]}>{line}</p>}
      {children}
    </section>
  );
}

/** This month's figures (story 247). */
export function MonthFigures({ month }: Readonly<{ month: MarkingMonth }>): ReactNode {
  return (
    <dl className={styles["figs"]}>
      {monthFigures(month).map((figure) => (
        <div key={figure.label} className={styles["fig"]}>
          <dt>{figure.label}</dt>
          <dd>{figure.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The AI Provider (story 247): the provider, the pinned model, calls a minute, and the test. */
export function ProviderFacts({ provider }: Readonly<{ provider: ProviderShown }>): ReactNode {
  if (provider === null) return <p className={styles["empty"]}>{AI_MARKING.noProvider}</p>;
  return (
    <>
      <dl className={styles["dl"]}>
        <dt>AI Provider</dt>
        <dd>{provider.provider}</dd>
        <dt>Model</dt>
        <dd>{provider.model}, pinned</dd>
        <dt>Calls a minute</dt>
        <dd>{provider.callsPerMinute} at most</dd>
      </dl>
      <ConnectionTest draft={provider.draft} />
    </>
  );
}

/** The link to the AI Provider's Settings, at the top right of the page. */
export function SettingsLink(): ReactNode {
  return (
    <Link href="/admin/settings" className={styles["settings"]}>
      <Settings aria-hidden="true" strokeWidth={2.2} />
      {AI_MARKING.settings}
    </Link>
  );
}
