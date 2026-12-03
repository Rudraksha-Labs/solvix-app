"use client";

import { useState, useTransition } from "react";

import type { ActionResult } from "@/lib/entry/server";

import { useSaved } from "./settings-card";
import { NOT_SENT, outcomeOf } from "./words";

type Sendable = ActionResult<
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string; readonly retryAfterSeconds?: number }
>;

export type Save<V> = {
  /** Send these values; says "Saved" (or `savedText`) when kept, else shows the problem. */
  readonly send: (values: V, savedText?: string) => Promise<boolean>;
  readonly pending: boolean;
  /** What went wrong with the last save, in words; empty when nothing did. */
  readonly problem: string;
  readonly clearProblem: () => void;
};

/**
 * One Settings save (ticket 12): the action is called with the values, and the section's
 * "Saved" sign shows when it is kept; a refusal is said in words where the form is.
 */
export function useSave<V>(action: (values: V) => Promise<Sendable>): Save<V> {
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState("");
  const say = useSaved();
  return {
    send: (values, savedText) =>
      new Promise((resolve) => {
        startTransition(async () => {
          const outcome = await action(values).then(outcomeOf, () => ({
            saved: false as const,
            problem: NOT_SENT,
          }));
          setProblem(outcome.saved ? "" : outcome.problem);
          if (outcome.saved) say(savedText);
          resolve(outcome.saved);
        });
      }),
    pending,
    problem,
    clearProblem: () => {
      setProblem("");
    },
  };
}
