"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { SEARCH_MAX, studentsHref, TIER_FILTERS, type StudentsQuery } from "@/lib/forms/students";

import styles from "./list.module.css";

/**
 * The Students list's filter bar (story 183; 10.20; prototype: Admin, Students): search by name
 * or email, and the Tier and Consultancy as selects. Every choice is part of the address, so the
 * server reads it and a filtered list can be shared; the search follows typing after a short
 * pause, and Enter sends it at once.
 */

type Props = {
  readonly query: StudentsQuery;
  /** The Tiers' names by rank, from Settings (DS-9: chosen by rank). */
  readonly tierNames: readonly [string, string, string];
  readonly consultancies: readonly { readonly id: string; readonly name: string }[];
};

const TYPING_PAUSE_MS = 350;

function useSearch(query: StudentsQuery) {
  const router = useRouter();
  const [text, setText] = useState(query.q);
  /** The search last sent; a different one in the address came from elsewhere (Clear filters). */
  const [sent, setSent] = useState(query.q);
  if (query.q !== sent) {
    setSent(query.q);
    setText(query.q);
  }
  useEffect(() => {
    if (text.trim() === sent) return undefined;
    const timer = setTimeout(() => {
      setSent(text.trim());
      router.replace(studentsHref({ ...query, q: text.trim(), page: 1 }));
    }, TYPING_PAUSE_MS);
    // A link followed during the pause is leaving this page: the old page stays until the next
    // one is ready, and a search sent then would bring the list back over it.
    const leave = (event: MouseEvent): void => {
      if (event.target instanceof Element && event.target.closest("a[href]") !== null)
        clearTimeout(timer);
    };
    document.addEventListener("click", leave, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", leave, true);
    };
  }, [text, sent, query, router]);
  return { text, setText, setSent, router };
}

function SearchField({
  text,
  onText,
}: Readonly<{ text: string; onText: (text: string) => void }>): ReactNode {
  return (
    <div className={styles["field"]}>
      <label htmlFor="st-q">Search by name or email</label>
      <div className={styles["searchBox"]}>
        <Search aria-hidden="true" strokeWidth={2.2} />
        <input
          id="st-q"
          className={styles["inp"]}
          type="search"
          value={text}
          maxLength={SEARCH_MAX}
          autoComplete="off"
          placeholder="Search by name or email"
          onChange={(event) => {
            onText(event.currentTarget.value);
          }}
        />
      </div>
    </div>
  );
}

type SelectProps = {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly options: readonly (readonly [value: string, words: string])[];
  readonly onPick: (value: string) => void;
};

function Select({ id, label, value, options, onPick }: SelectProps): ReactNode {
  return (
    <div className={styles["field"]}>
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        className={styles["inp"]}
        value={value}
        onChange={(event) => {
          onPick(event.currentTarget.value);
        }}
      >
        {options.map(([option, words]) => (
          <option key={option} value={option}>
            {words}
          </option>
        ))}
      </select>
    </div>
  );
}

export function StudentsFilters({ query, tierNames, consultancies }: Props): ReactNode {
  const { text, setText, setSent, router } = useSearch(query);
  const go = (change: Partial<StudentsQuery>): void => {
    setSent(text.trim());
    router.push(studentsHref({ ...query, q: text.trim(), ...change, page: 1 }));
  };
  return (
    <form
      className={styles["bar"]}
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        go({});
      }}
    >
      <SearchField text={text} onText={setText} />
      <Select
        {...{ id: "st-tier", label: "Tier", value: query.tier }}
        options={tierOptions(tierNames)}
        onPick={(value) => {
          go({ tier: tierOf(value) });
        }}
      />
      <Select
        {...{ id: "st-cons", label: "Consultancy", value: query.consultancy }}
        options={[
          ["all", "All"],
          ["none", "No Consultancy"],
          ...consultancies.map((item) => [item.id, item.name] as const),
        ]}
        onPick={(value) => {
          go({ consultancy: value });
        }}
      />
    </form>
  );
}

/** Every Tier by name, then every paid Tier at once (the Overview's With Premium), then a Trial. */
function tierOptions(names: readonly string[]) {
  const byName = names.map((name, rank) => [String(rank), name] as const);
  return [
    ["all", "All Tiers"],
    ...byName,
    ["premium", "With Premium"],
    ["trial", "On a Trial"],
  ] as const;
}

function tierOf(value: string): StudentsQuery["tier"] {
  return TIER_FILTERS.find((tier) => tier === value) ?? "all";
}
