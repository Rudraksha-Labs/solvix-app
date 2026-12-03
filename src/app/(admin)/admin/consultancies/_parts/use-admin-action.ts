"use client";

import { useState, useTransition } from "react";

import { useToast } from "@/components/toast/toast";
import type { FormState } from "@/lib/entry/server";

import { SOMETHING_WRONG } from "../../../../(auth)/_components/refusal";
import type { Said } from "./words";

const NOT_DONE: Said = { text: SOMETHING_WRONG, failed: true };

type Action<R> = (previous: FormState<R>, data: FormData) => Promise<FormState<R>>;

export type AdminAction = {
  readonly send: (data: FormData) => void;
  readonly pending: boolean;
  /** Why the last try was refused, to show in place; null when it was not. */
  readonly refusal: string | null;
};

/**
 * One form of the Consultancies pages: sent through its admin action; what happened is said in
 * a toast (10.8) and `onDone` runs on success (a dialog closes, a switch keeps its place); a
 * refusal is also kept to show in place, where the Admin can put it right.
 */
export function useAdminAction<R>(
  action: Action<R>,
  wordsOf: (result: R) => Said,
  onDone?: (result: R, ok: boolean) => void,
): AdminAction {
  const [refusal, setRefusal] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  return {
    pending,
    refusal,
    send: (data) => {
      startTransition(async () => {
        const answer = await action(null, data).catch(() => null);
        const said = answer?.ok === true ? wordsOf(answer.data) : NOT_DONE;
        toast.show(said.text, said.failed ? "failed" : "done");
        setRefusal(said.failed ? said.text : null);
        if (answer?.ok === true) onDone?.(answer.data, !said.failed);
      });
    },
  };
}
