import { ArrowLeft, ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

import { LinkPending } from "@/components/brand/link-pending";
import { ButtonLink } from "@/components/form/button";
import type { BankFilter } from "@/modules/question-bank";

import styles from "./bank.module.css";
import { bankHref } from "./words";

/**
 * The Question Bank a page at a time (owner, 8 December 2026): Previous, "Page N of M" and Next together in the middle, below the list, a little apart from it (owner, 8 December 2026),
 * each keeping the filters; nothing when everything fits on one page.
 */
export function BankPages({
  filter,
  page,
  pages,
}: Readonly<{ filter: BankFilter; page: number; pages: number }>): ReactNode {
  if (pages <= 1) return null;
  return (
    <nav className={styles["pages"]} aria-label="Pages">
      {page > 1 ? (
        <ButtonLink href={bankHref(filter, { page: page - 1 })} variant="ghost" small>
          <ArrowLeft aria-hidden="true" strokeWidth={2.4} />
          Previous
          <LinkPending />
        </ButtonLink>
      ) : (
        <span />
      )}
      <span className={styles["pageNo"]} aria-current="page">
        Page {page} of {pages}
      </span>
      {page < pages ? (
        <ButtonLink href={bankHref(filter, { page: page + 1 })} variant="ghost" small>
          Next
          <ArrowRight aria-hidden="true" strokeWidth={2.4} />
          <LinkPending />
        </ButtonLink>
      ) : (
        <span />
      )}
    </nav>
  );
}
