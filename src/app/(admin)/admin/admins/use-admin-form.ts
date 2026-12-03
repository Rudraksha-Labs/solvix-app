"use client";

import { useState, useTransition } from "react";

import { useToast, type Toaster } from "@/components/toast/toast";
import type { FormState } from "@/lib/entry/server";

import { SOMETHING_WRONG } from "../../../(auth)/_components/refusal";
import { resultWords, type AdminsAction, type AdminsResult } from "./words";

type Action<R extends AdminsResult> = (
  previous: FormState<R>,
  data: FormData,
) => Promise<FormState<R>>;

export type AdminForm = {
  readonly send: (data: FormData) => void;
  readonly pending: boolean;
  /** Why the last try was refused, to show in place; null when it was not. */
  readonly refusal: string | null;
};

/** The words for the last answer: what was done, or why not. */
function answerWords(name: AdminsAction, state: NonNullable<FormState<AdminsResult>>) {
  return state.ok ? resultWords(name, state.data) : { text: SOMETHING_WRONG, failed: true };
}

/**
 * An Admins page form: sends through its admin action; a success is said in a toast and `onDone`
 * runs (a dialog closes); a refusal is kept to show in place. The toast is shown as soon as the
 * answer comes, not from an effect, because the answer often redraws the row (Deactivate becomes
 * Reactivate, a cancelled invite goes) and this form goes with it.
 */
export function useAdminForm<R extends AdminsResult>(
  action: Action<R>,
  name: AdminsAction,
  onDone?: () => void,
): AdminForm {
  const [state, setState] = useState<FormState<R>>(null);
  const transition = useTransition();
  const toast = useToast();
  const send = (data: FormData): void => {
    transition[1](async () => {
      const answer = await action(state, data);
      setState(answer);
      if (answer !== null) say(toast, answerWords(name, answer), onDone);
    });
  };
  return { send, pending: transition[0], refusal: refusalOf(name, state) };
}

/** Why the last try was refused, or null. */
function refusalOf(name: AdminsAction, state: FormState<AdminsResult>): string | null {
  const words = state === null ? null : answerWords(name, state);
  return words?.failed === true ? words.text : null;
}

/** Say the answer in a toast; a success also runs `onDone`. */
function say(
  toast: Toaster,
  words: { readonly text: string; readonly failed: boolean },
  onDone: (() => void) | undefined,
): void {
  toast.show(words.text, words.failed ? "failed" : "done");
  if (!words.failed) onDone?.();
}
