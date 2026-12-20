"use client";

import { CircleCheck, CircleX } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { errorId, FieldError } from "@/components/form/text-field";

import styles from "./settings.module.css";
import type { SettingSave } from "./use-setting-save";
import { notSavedWords, SAVED } from "./words";

/**
 * The pieces every Settings section is made of (prototype: Admin, Settings): rows of a label
 * and its control with the reason under it, groups with a small heading, the "Not saved" line at
 * the top, and the save button with "Saved. This is live now." beside it.
 */

/** What a field points at: its hint, and its reason when it has one. */
export type ProblemProps = {
  readonly "aria-invalid"?: "true";
  readonly "aria-describedby"?: string;
};

export function fieldProblem(id: string, problem: string | undefined, hint?: string): ProblemProps {
  const described = [hint, problem === undefined ? undefined : errorId(id)].filter(Boolean);
  return {
    ...(problem === undefined ? {} : { "aria-invalid": "true" }),
    ...(described.length === 0 ? {} : { "aria-describedby": described.join(" ") }),
  };
}

export function Row({
  id,
  label,
  problem,
  stack = false,
  children,
}: Readonly<{
  id: string;
  label: string;
  problem?: string | undefined;
  /** The control with its hints under it, not beside it. */
  stack?: boolean;
  children: ReactNode;
}>): ReactNode {
  return (
    <>
      <label className={styles["label"]} htmlFor={id}>
        {label}
      </label>
      <div className={styles["control"]} data-stack={stack ? "true" : undefined}>
        {children}
      </div>
      {problem === undefined ? null : (
        <div className={styles["rowError"]}>
          <FieldError id={id} error={problem} />
        </div>
      )}
    </>
  );
}

export function Group({
  title,
  children,
  first = false,
}: Readonly<{ title?: string; children: ReactNode; first?: boolean }>): ReactNode {
  return (
    <div className={styles["group"]} data-first={first ? "true" : undefined}>
      {title === undefined ? null : <h4 className={styles["groupHead"]}>{title}</h4>}
      {children}
    </div>
  );
}

/** "Not saved." with the reason, which takes the focus each time a save is refused; or nothing. */
export function NotSaved({ saving }: Readonly<{ saving: SettingSave }>): ReactNode {
  const { shown } = saving;
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    ref.current?.focus();
  }, [shown]);
  if (shown.kind !== "problems" && shown.kind !== "failed") return null;
  const words = shown.kind === "problems" ? notSavedWords(shown.problems) : shown.message;
  return (
    <div ref={ref} tabIndex={-1} className={styles["note"]} role="alert">
      <CircleX aria-hidden="true" strokeWidth={2.4} />
      <p>{words}</p>
    </div>
  );
}

export function SaveBar({
  saving,
  label,
  draft,
}: Readonly<{ saving: SettingSave; label: string; draft: unknown }>): ReactNode {
  return (
    <div className={styles["save"]}>
      <Button
        variant="ink"
        small
        disabled={saving.pending}
        onClick={() => {
          saving.save(draft);
        }}
      >
        {saving.pending ? "Saving…" : label}
      </Button>
      <span role="status" className={styles["saved"]}>
        {saving.shown.kind === "saved" ? (
          <>
            <CircleCheck aria-hidden="true" strokeWidth={2.4} />
            {SAVED}
          </>
        ) : null}
      </span>
    </div>
  );
}
