import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ModuleGlyph } from "@/components/brand/module-glyph";
import { ButtonLink } from "@/components/form/button";
import { TIERS_PAGE } from "@/components/ui/tier-badge";
import { WrappedPiece } from "@/components/ui/wrapped-piece";
import { bandText } from "@/lib/forms/band-tables";
import { staggerStyle } from "@/lib/motion";
import type { ListedTest } from "@/modules/question-bank";
import type { ProgressReport, Totals } from "@/modules/progress";

import tests from "../../tests/tests.module.css";
import { KIND_NAMES } from "../../tests/_words/test-words";
import { None } from "../_charts/none-card";
import styles from "./progress.module.css";
import { moduleName, nextWords, PROGRESS } from "./words";

/** The Progress page's smaller cards (ticket 36; prototype: Progress). Server components. */

const ICON = { "aria-hidden": true, strokeWidth: 2.6 } as const;

function Stat({ value, label }: Readonly<{ value: string; label: string }>): ReactNode {
  return (
    <div className={styles["stat"]}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

export function TotalsCard({ totals }: Readonly<{ totals: Totals }>): ReactNode {
  const best =
    totals.best === null
      ? "—"
      : `${bandText(totals.best.band)} in ${moduleName(totals.best.module)}`;
  return (
    <section className={`${styles["card"] ?? ""} enter`} aria-labelledby="totals-title">
      <h2 id="totals-title">Totals</h2>
      <div className={styles["totals"]}>
        <Stat value={String(totals.tests)} label="tests done" />
        <Stat value={String(totals.express)} label="Express Mocks" />
        <Stat value={String(totals.module)} label="Module Mocks" />
        <Stat value={String(Math.round(totals.minutes / 60))} label="hours in tests" />
        <Stat value={String(totals.days)} label="days practised" />
        <Stat value={best} label="best band (estimate)" />
      </div>
      <p className={styles["note"]}>
        Totals count everything since you joined and do not change with the filters.
      </p>
    </section>
  );
}

export function ScoreTotals({
  totals,
  tierName,
}: Readonly<{ totals: Totals; tierName: string }>): ReactNode {
  return (
    <section className={`${styles["card"] ?? ""} enter`} aria-labelledby="totals-title">
      <h2 id="totals-title">Totals</h2>
      <div className={styles["totals"]} data-two="">
        <Stat value={String(totals.express)} label="Express Mocks done" />
        <Stat value={String(totals.allRight)} label="with every answer right" />
      </div>
      <p className={styles["note"]}>
        On {tierName} you take Express Mocks, which give a score but not a Band Score.
      </p>
    </section>
  );
}

function testLine(test: ListedTest): string {
  return `${test.title} · ${KIND_NAMES[test.kind]} · ${String(test.minutes)} min`;
}

export function NextCard({
  report,
  canClear,
}: Readonly<{ report: ProgressReport; canClear: boolean }>): ReactNode {
  const offers = report.next.flatMap((offer) =>
    offer.test === null ? [] : [{ ...offer, test: offer.test }],
  );
  return (
    <section className={`${styles["card"] ?? ""} enter`} data-span="" aria-labelledby="next-title">
      <h2 id="next-title">What to do next</h2>
      {offers.length === 0 ? (
        <None text="No Test to offer here yet. New Tests are added often." canClear={canClear} />
      ) : (
        <ul className={styles["nexts"]}>
          {offers.map(({ step, test }, index) => (
            <li key={step.module} className="enter" style={staggerStyle(index)}>
              <Link className={styles["next"]} data-m={step.module} href={`/tests/${test.id}`}>
                <span className={tests["chip"]} data-m={step.module}>
                  <ModuleGlyph module={step.module} />
                </span>
                <span>
                  <b>{nextWords(step, report.bands)}</b>
                  <span className={styles["note"]}>{testLine(test)}</span>
                </span>
                <ArrowRight {...ICON} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const LOCKED = [
  ["Where you stand", "Each Module's band against your target"],
  ["Bands over time", "A line for each Module, mock by mock"],
  ["Question Types and Criteria", "Where the marks are lost"],
] as const;

export function LocksCard({ comesWith }: Readonly<{ comesWith: string }>): ReactNode {
  return (
    <section className={`${styles["card"] ?? ""} enter`} data-span="" aria-labelledby="locks-title">
      <h2 id="locks-title">With {comesWith}, this page also shows</h2>
      <div className={styles["locks"]}>
        {LOCKED.map(([title, text]) => (
          <WrappedPiece key={title} title={title} text={`${text}. With ${comesWith}.`} />
        ))}
      </div>
      <div>
        <ButtonLink href={TIERS_PAGE}>See {comesWith}</ButtonLink>
      </div>
    </section>
  );
}

export function FirstTest({ test }: Readonly<{ test: ListedTest | null }>): ReactNode {
  return (
    <section
      className={`${styles["first"] ?? ""} enter`}
      data-m="reading"
      aria-labelledby="first-title"
    >
      <span className={styles["eyebrow"]}>{PROGRESS.firstEyebrow}</span>
      <h2 id="first-title">{PROGRESS.firstTitle}</h2>
      <p>{test === null ? PROGRESS.noFirst : PROGRESS.firstText}</p>
      {test === null ? null : (
        <div>
          <ButtonLink href={`/tests/${test.id}`}>
            {PROGRESS.firstLink}
            <ArrowRight {...ICON} />
          </ButtonLink>
        </div>
      )}
    </section>
  );
}
