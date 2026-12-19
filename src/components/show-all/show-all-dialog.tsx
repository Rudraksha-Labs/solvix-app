"use client";

import { ArrowLeft, ArrowRight, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { ButtonLink } from "@/components/form/button";
import fields from "@/components/form/field.module.css";

import { QUERY_MAX } from "./address";
import styles from "./show-all.module.css";

/**
 * The "Show all" pop-up (decision 186; design system 10.7): every Test or Result of one Module and
 * Test Kind, a page at a time, searched by title. Its list is drawn on the server; this part only
 * changes the address: typing searches after a short pause (replacing the address, from page
 * one), Previous and Next go to another page, and closing (Escape, the close button, a click
 * outside) goes back to the page's own address and gives focus back to "Show all".
 */

export type ShowAllProps = {
  readonly title: string;
  /** The page's address without the pop-up. */
  readonly closeHref: string;
  /** The pop-up's address without a search or page. */
  readonly searchHref: string;
  readonly query: string;
  readonly page: number;
  readonly pages: number;
  readonly total: number;
  readonly previousHref: string | null;
  readonly nextHref: string | null;
  /** What to say when nothing matches the search. */
  readonly empty: string;
  /** The "Show all" link that opened it, focused again on closing. */
  readonly returnFocusId: string;
  readonly children: ReactNode;
};

const PAUSE_MS = 300;

function searchAddress(searchHref: string, query: string): string {
  const trimmed = query.trim().slice(0, QUERY_MAX);
  return trimmed === "" ? searchHref : `${searchHref}&${new URLSearchParams({ q: trimmed })}`;
}

/** Searching after a short pause: the address is replaced, so the search starts at page one. */
function useSearch(query: string, searchHref: string) {
  const router = useRouter();
  const [value, setValue] = useState(query);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  const search = (next: string, wait: number): void => {
    setValue(next);
    if (timer.current !== null) clearTimeout(timer.current);
    const go = (): void => {
      router.replace(searchAddress(searchHref, next), { scroll: false });
    };
    if (wait === 0) go();
    else timer.current = setTimeout(go, wait);
  };
  return { value, search };
}

function SearchBox({ query, searchHref }: Readonly<{ query: string; searchHref: string }>) {
  const { value, search } = useSearch(query, searchHref);
  return (
    <div className={styles["search"]} role="search">
      <Search aria-hidden="true" strokeWidth={2.4} className={styles["searchIcon"]} />
      <input
        type="search"
        aria-label="Search by title"
        placeholder="Search by title"
        className={`${fields["inp"] ?? ""} ${styles["searchInput"] ?? ""}`}
        value={value}
        maxLength={QUERY_MAX}
        onChange={(event) => {
          search(event.currentTarget.value, PAUSE_MS);
        }}
      />
      {value === "" ? null : (
        <button
          type="button"
          className={styles["clear"]}
          aria-label="Clear the search"
          onClick={() => {
            search("", 0);
          }}
        >
          <X aria-hidden="true" strokeWidth={2.4} />
        </button>
      )}
    </div>
  );
}

function Pages(props: Readonly<ShowAllProps>): ReactNode {
  if (props.pages <= 1) return null;
  return (
    <nav className={styles["pages"]} aria-label="Pages">
      {props.previousHref === null ? (
        <span />
      ) : (
        <ButtonLink href={props.previousHref} variant="ghost" small scroll={false}>
          <ArrowLeft aria-hidden="true" strokeWidth={2.4} />
          Previous
        </ButtonLink>
      )}
      <span className={styles["pageNo"]} aria-current="page">
        Page {props.page} of {props.pages}
      </span>
      {props.nextHref === null ? (
        <span />
      ) : (
        <ButtonLink href={props.nextHref} variant="ghost" small scroll={false}>
          Next
          <ArrowRight aria-hidden="true" strokeWidth={2.4} />
        </ButtonLink>
      )}
    </nav>
  );
}

export function ShowAllDialog(props: Readonly<ShowAllProps>): ReactNode {
  const router = useRouter();
  return (
    <Dialog
      open
      student
      sheet
      wide
      tall
      title={props.title}
      onOpenChange={(open) => {
        if (!open) router.push(props.closeHref, { scroll: false });
      }}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        document.getElementById(props.returnFocusId)?.focus();
      }}
      footer={<Pages {...props} />}
    >
      <SearchBox key={props.searchHref} query={props.query} searchHref={props.searchHref} />
      {props.total === 0 ? (
        <p className={styles["empty"]} role="status">
          {props.empty}
        </p>
      ) : (
        <div className={styles["list"]}>{props.children}</div>
      )}
    </Dialog>
  );
}
