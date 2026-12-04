import Link from "next/link";
import type { ReactNode } from "react";

import { MarkShapes } from "@/components/brand/solvix-mark";
import { ModuleGlyph } from "@/components/brand/module-glyph";

import { MODULE_NAMES } from "../_words/test-words";
import styles from "../tests.module.css";
import { PAGE_MODULES, type Filter } from "./view";
import { TESTS } from "./words";

/**
 * The Module filters (design system 10.20; story 60; decision 121): All, then each Module with
 * its glyph. Each is a link, so the chosen filter is part of the page's address: Home's Module
 * tiles open it, and going back keeps it.
 */

export function filterHref(filter: Filter): string {
  return filter === "all" ? "/tests" : `/tests?module=${filter}`;
}

function FilterLink({
  filter,
  chosen,
  children,
}: Readonly<{ filter: Filter; chosen: boolean; children: ReactNode }>): ReactNode {
  return (
    <Link
      className={styles["fbtn"]}
      href={filterHref(filter)}
      data-m={filter === "all" ? undefined : filter}
      aria-current={chosen ? "page" : undefined}
      scroll={false}
    >
      {children}
    </Link>
  );
}

export function ModuleFilters({ filter }: Readonly<{ filter: Filter }>): ReactNode {
  return (
    <nav className={styles["filters"]} aria-label={TESTS.filters}>
      <FilterLink filter="all" chosen={filter === "all"}>
        <span className={styles["fglyph"]}>
          <MarkShapes />
        </span>
        {TESTS.all}
      </FilterLink>
      {PAGE_MODULES.map((module) => (
        <FilterLink key={module} filter={module} chosen={filter === module}>
          <span className={styles["fglyph"]}>
            <ModuleGlyph module={module} />
          </span>
          {MODULE_NAMES[module]}
        </FilterLink>
      ))}
    </nav>
  );
}
