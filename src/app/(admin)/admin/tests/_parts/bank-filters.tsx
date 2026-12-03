"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import type { BankFilter } from "@/modules/question-bank";

import styles from "./bank.module.css";
import { BANK_SELECTS, bankHref, STATE_ORDER, STATE_WORDS } from "./words";

function StateTabs({ filter }: Readonly<{ filter: BankFilter }>): ReactNode {
  return (
    <nav className={styles["seg"]} aria-label="State">
      {([undefined, ...STATE_ORDER] as const).map((state) => (
        <Link
          key={state ?? "all"}
          href={bankHref(filter, { state })}
          aria-current={filter.state === state ? "true" : undefined}
        >
          {state === undefined ? "All" : STATE_WORDS[state]}
        </Link>
      ))}
    </nav>
  );
}

/**
 * The Question Bank's filter bar (10.20; story 210): the state as tabs at the left, the Module
 * and the Test Kind as selects at the right. Every choice is part of the address, so a filtered
 * list can be shared and the server reads it.
 */
export function BankFilters({ filter }: Readonly<{ filter: BankFilter }>): ReactNode {
  const router = useRouter();
  return (
    <div className={styles["bar"]}>
      <StateTabs filter={filter} />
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
                router.push(bankHref(filter, select.change(event.currentTarget.value)));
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
    </div>
  );
}
