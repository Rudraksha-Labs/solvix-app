"use client";

import { useState, useTransition, type TransitionStartFunction } from "react";
import type { z } from "zod";

import { useToast, type Toaster } from "@/components/toast/toast";
import type { FormState } from "@/lib/entry/server";
import { settingProblems } from "@/lib/forms/settings";

import { SAVED, saveOutcome, type SaveAnswer, type SaveOutcome } from "./words";

type SaveAction = (
  previous: FormState<SaveAnswer>,
  data: FormData,
) => Promise<FormState<SaveAnswer>>;

export type Shown = SaveOutcome | { readonly kind: "idle" };

export type SettingSave = {
  readonly save: (draft: unknown) => void;
  readonly pending: boolean;
  readonly shown: Shown;
  /** The reason under one field ("1.allowance.express"), or undefined. */
  readonly problem: (path: string) => string | undefined;
};

type SaveDeps = {
  readonly action: SaveAction;
  readonly schema: z.ZodType;
  readonly show: (shown: Shown) => void;
  readonly toast: Toaster;
  readonly startTransition: TransitionStartFunction;
};

/** The section's value as the one form field its action takes. */
function valueData(draft: unknown): FormData {
  const data = new FormData();
  data.set("value", JSON.stringify(draft));
  return data;
}

/** Check the draft here first; send it only when it may be saved. */
function saveDraft(deps: SaveDeps, draft: unknown): void {
  const problems = settingProblems(deps.schema, draft);
  if (Object.keys(problems).length > 0) {
    deps.show({ kind: "problems", problems });
    return;
  }
  deps.startTransition(async () => {
    const outcome = saveOutcome(await deps.action(null, valueData(draft)));
    deps.show(outcome);
    if (outcome.kind === "saved") deps.toast.show(SAVED, "done");
  });
}

/**
 * A Settings section's save (prototype: Admin, Settings): the draft is checked here first with
 * the same schema the server uses, so a wrong value is marked at once and nothing is sent; then
 * the section's admin action stores it, and "Saved. This is live now." is said in place and in a
 * toast. A refusal from the server is shown the same way.
 */
export function useSettingSave(action: SaveAction, schema: z.ZodType): SettingSave {
  const [shown, show] = useState<Shown>({ kind: "idle" });
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  return {
    pending,
    shown,
    save: (draft) => {
      saveDraft({ action, schema, show, toast, startTransition }, draft);
    },
    problem: (path) => (shown.kind === "problems" ? shown.problems[path] : undefined),
  };
}
