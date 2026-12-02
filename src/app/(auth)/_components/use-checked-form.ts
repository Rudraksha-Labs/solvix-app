"use client";

import { startTransition, useActionState, useState, type SubmitEvent } from "react";
import type { z } from "zod";

import type { FormState } from "@/lib/entry/server";
import { entriesToObject } from "@/lib/entry";
import { fieldMessages } from "@/lib/forms/accounts";

type FormAction<R> = (previous: FormState<R>, data: FormData) => Promise<FormState<R>>;

export type CheckedForm<R> = {
  readonly state: FormState<R>;
  readonly pending: boolean;
  readonly errors: Readonly<Record<string, string>>;
  readonly onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  /** The form's action as well, so the form still works before its script has loaded. */
  readonly action: (data: FormData) => void;
};

/**
 * A form checked in the browser with its own schema before it is sent, so each field says at
 * once what to do (the server checks again). Sent through the server action without resetting
 * the fields, so a refused log-in keeps what was typed.
 */
type Errors = Readonly<Record<string, string>>;

function submitter(
  schema: z.ZodObject,
  showErrors: (errors: Errors) => void,
  send: (data: FormData) => void,
): (event: SubmitEvent<HTMLFormElement>) => void {
  return (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const found = fieldMessages(schema, entriesToObject(data.entries()));
    showErrors(found);
    const first = Object.keys(found)[0];
    if (first !== undefined) {
      form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    startTransition(() => {
      send(data);
    });
  };
}

export function useCheckedForm<R>(schema: z.ZodObject, action: FormAction<R>): CheckedForm<R> {
  const [state, send, pending] = useActionState(action, null);
  const [errors, setErrors] = useState<Errors>({});
  return { state, pending, errors, onSubmit: submitter(schema, setErrors, send), action: send };
}
