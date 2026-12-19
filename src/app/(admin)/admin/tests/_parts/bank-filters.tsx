"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";

import { LinkPending, useReportPending } from "@/components/brand/link-pending";
import { ModuleGlyph } from "@/components/brand/module-glyph";
import { MODULES } from "@/lib/test-format";
import type { BankFilter } from "@/modules/question-bank";

import filters from "../../../../(student)/tests/tests.module.css";
import styles from "./bank.module.css";
import { BANK_SELECTS, bankHref, MODULE_WORDS } from "./words";

/**
 * The Module tabs (decision 185; no All since owner, 8 December 2026): each Module with its glyph, built like the Tests and
 * Results pages' filters (10.20). Each keeps the other filters, in the address.
 */
function ModuleTabs({ filter }: Readonly<{ filter: BankFilter }>): ReactNode {
  return (
    <nav className={filters["filters"]} aria-label="Module">
      {MODULES.map((module) => (
        <Link
          key={module}
          className={filters["fbtn"]}
          href={bankHref(filter, { module })}
          data-m={module}
          aria-current={filter.module === module ? "page" : undefined}
          scroll={false}
        >
          <span className={filters["fglyph"]}>
            <ModuleGlyph module={module} />
          </span>
          {MODULE_WORDS[module]}
          <LinkPending />
        </Link>
      ))}
    </nav>
  );
}

/**
 * The Question Bank's filters (10.20; story 210; decisions 185 and owner, 8 December 2026): the
 * Module tabs, then the state and the Test Kind as selects, all on one row (wrapping on a phone).
 * Every choice is part of the address, so a filtered list can be shared and the server reads it;
 * a changed filter starts again from page one, with the loader over the list while it comes.
 */
export function BankFilters({ filter }: Readonly<{ filter: BankFilter }>): ReactNode {
  return (
    <div className={styles["filterRow"]}>
      <ModuleTabs filter={filter} />
      <Selects filter={filter} />
    </div>
  );
}

function Selects({ filter }: Readonly<{ filter: BankFilter }>): ReactNode {
  const router = useRouter();
  const [switching, startSwitch] = useTransition();
  useReportPending(switching);
  return (
    <div className={styles["selects"]}>
      {BANK_SELECTS.map((select) => (
        <span key={select.key}>
          <label className={styles["hidden"]} htmlFor={`bk-${select.key}`}>
            {select.label}
          </label>
          <select
            id={`bk-${select.key}`}
            className={styles["inp"]}
            value={filter[select.key] ?? ""}
            onChange={(event) => {
              const href = bankHref(filter, select.change(event.currentTarget.value));
              startSwitch(() => {
                router.push(href);
              });
            }}
          >
            {select.options.map(([value, words]) => (
              <option key={value} value={value}>
                {words}
              </option>
            ))}
          </select>
        </span>
      ))}
    </div>
  );
}
