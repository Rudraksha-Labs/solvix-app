"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ChangeEvent, ReactNode } from "react";

import { MarkShapes } from "@/components/brand/solvix-mark";
import { ModuleGlyph } from "@/components/brand/module-glyph";
import {
  filtered,
  NO_FILTER,
  PROGRESS_KINDS,
  PROGRESS_MODULES,
  PROGRESS_PERIODS,
  progressHref,
  type ProgressFilter,
} from "@/lib/forms/progress";

import tests from "../../tests/tests.module.css";
import styles from "./progress.module.css";
import { filterWords, KIND_CHOICES, moduleName, PERIOD_CHOICES, PROGRESS } from "./words";

/**
 * The Progress filters (design system 10.20 `.pfilters`; story 145): the Module filters, then the
 * kind and the period, sticky under the page head, with what is set and "Clear filters". Every
 * choice is the page's address, so the server draws the charts with it and going back keeps it.
 */

function ModuleLink({
  filter,
  module,
  children,
}: Readonly<{
  filter: ProgressFilter;
  module: ProgressFilter["module"];
  children: ReactNode;
}>): ReactNode {
  return (
    <Link
      className={tests["fbtn"]}
      href={progressHref({ ...filter, module })}
      data-m={module ?? undefined}
      aria-current={filter.module === module ? "page" : undefined}
      scroll={false}
    >
      {children}
    </Link>
  );
}

function pick<T extends string>(choices: readonly T[], value: string): T | null {
  return choices.find((choice) => choice === value) ?? null;
}

function ModuleLinks({ filter }: Readonly<{ filter: ProgressFilter }>): ReactNode {
  return (
    <nav className={tests["filters"]} aria-label="Module">
      <ModuleLink filter={filter} module={null}>
        <span className={tests["fglyph"]}>
          <MarkShapes />
        </span>
        All
      </ModuleLink>
      {PROGRESS_MODULES.map((module) => (
        <ModuleLink key={module} filter={filter} module={module}>
          <span className={tests["fglyph"]}>
            <ModuleGlyph module={module} />
          </span>
          {moduleName(module)}
        </ModuleLink>
      ))}
    </nav>
  );
}

type Choice = { readonly value: string; readonly label: string };

function Select({
  id,
  label,
  value,
  choices,
  choose,
}: Readonly<{
  id: string;
  label: string;
  value: string;
  choices: readonly Choice[];
  choose: (value: string) => void;
}>): ReactNode {
  return (
    <>
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <select
        id={id}
        className={styles["select"]}
        value={value}
        onChange={(event: ChangeEvent<HTMLSelectElement>) => {
          choose(event.target.value);
        }}
      >
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </select>
    </>
  );
}

function KindAndPeriod({ filter }: Readonly<{ filter: ProgressFilter }>): ReactNode {
  const router = useRouter();
  const go = (next: ProgressFilter) => {
    router.push(progressHref(next), { scroll: false });
  };
  return (
    <>
      <Select
        id="pf-kind"
        label={PROGRESS.kindLabel}
        value={filter.kind ?? ""}
        choices={KIND_CHOICES}
        choose={(value) => {
          go({ ...filter, kind: pick(PROGRESS_KINDS, value) });
        }}
      />
      <Select
        id="pf-period"
        label={PROGRESS.periodLabel}
        value={filter.period ?? ""}
        choices={PERIOD_CHOICES}
        choose={(value) => {
          go({ ...filter, period: pick(PROGRESS_PERIODS, value) });
        }}
      />
    </>
  );
}

export function ProgressFilters({
  filter,
  scoresOnly,
}: Readonly<{ filter: ProgressFilter; scoresOnly: boolean }>): ReactNode {
  return (
    <div className={styles["filters"]} role="group" aria-label={PROGRESS.filters}>
      <ModuleLinks filter={filter} />
      <div className={styles["filterRow"]}>
        {scoresOnly ? null : <KindAndPeriod filter={filter} />}
        <p className={styles["set"]} aria-live="polite">
          <span className={styles["hidden"]}>{filterWords(filter)} </span>
          {filtered(filter) ? (
            <Link className={styles["link"]} href={progressHref(NO_FILTER)} scroll={false}>
              {PROGRESS.clear}
            </Link>
          ) : null}
        </p>
      </div>
    </div>
  );
}
