"use client";

import type { ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button } from "@/components/form/button";

import styles from "./actions.module.css";
import type { ActionTest } from "./action-test";
import type { TestActionRunner } from "./use-test-action";
import type { TestAction } from "./words";

/**
 * The questions a Test's actions ask first (prototype: Admin, Question Bank): publishing,
 * hiding and deleting, the safe choice first; and, instead of asking to publish, what must be
 * fixed first.
 */

export type Open = TestAction | "blocked" | "menu" | null;

const ASKS = {
  publish: {
    title: (name: string) => `Publish “${name}”?`,
    body: "Students whose Tier includes it can start it at once. You can hide it again later.",
    yes: "Publish",
    danger: false,
  },
  hide: {
    title: (name: string) => `Hide “${name}” from Students?`,
    body: "Students will no longer see it in their list of Tests. Attempts already made and their Results are kept.",
    yes: "Hide the Test",
    danger: true,
  },
  delete: {
    title: (name: string) => `Delete “${name}”?`,
    body: "It has never been taken, so it can be deleted. This cannot be undone.",
    yes: "Delete the Test",
    danger: true,
  },
} as const;

type Asked = keyof typeof ASKS;

function isAsked(open: Open): open is Asked {
  return open === "publish" || open === "hide" || open === "delete";
}

/** Publish, or why not: a Test with things to fix shows them instead of asking. */
export function publishOrBlocked(test: ActionTest): Open {
  return test.problems.length > 0 ? "blocked" : "publish";
}

type Closing = { readonly onClose: () => void };

function closer(onClose: () => void): (open: boolean) => void {
  return (open) => {
    if (!open) onClose();
  };
}

function Blocked({ test, onClose }: Readonly<Closing & { test: ActionTest }>): ReactNode {
  const count = test.problems.length;
  return (
    <Dialog open onOpenChange={closer(onClose)} title={`“${test.title}” cannot be published yet`}>
      <p>{count === 1 ? "1 thing" : `${String(count)} things`} to fix first:</p>
      <ul className={styles["bullets"]}>
        {test.problems.map((problem) => (
          <li key={problem}>{problem}</li>
        ))}
      </ul>
    </Dialog>
  );
}

type AskingProps = {
  readonly test: ActionTest;
  readonly open: Open;
  readonly setOpen: (open: Open) => void;
  readonly act: TestActionRunner;
};

/** The dialog open now: a question before a change, or why the Test cannot be published. */
export function Asking({ test, open, setOpen, act }: Readonly<AskingProps>): ReactNode {
  const close = (): void => {
    setOpen(null);
  };
  if (open === "blocked") return <Blocked test={test} onClose={close} />;
  if (!isAsked(open)) return null;
  const ask = ASKS[open];
  const footer = (
    <>
      <Button variant="ghost" small onClick={close}>
        Not now
      </Button>
      <Button
        variant={ask.danger ? "danger" : "ink"}
        small
        disabled={act.pending}
        onClick={() => {
          act.run(open);
        }}
      >
        {act.pending ? "Working…" : ask.yes}
      </Button>
    </>
  );
  return (
    <Dialog open onOpenChange={closer(close)} title={ask.title(test.title)} footer={footer}>
      <p>{ask.body}</p>
    </Dialog>
  );
}
