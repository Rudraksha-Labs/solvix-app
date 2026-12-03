"use client";

import { useState, useTransition, type SubmitEvent } from "react";

import type { ActionResult } from "@/lib/entry/server";
import { partnerCodeEntry } from "@/lib/forms/consultancies";

import { answerOf, type CodeAnswer, type CodeOutcome, type CodePlace } from "./words";

export type SendCode = (values: { code: string }) => Promise<ActionResult<CodeAnswer>>;

type Answer = {
  /** What to do about the last code, in words; empty when nothing is wrong. */
  readonly problem: string;
  /** The Consultancy whose code was accepted; null until one is. */
  readonly accepted: string | null;
};

export type PartnerCodeForm = Answer & {
  readonly submit: (event: SubmitEvent<HTMLFormElement>) => void;
  readonly pending: boolean;
};

const INVALID = { ok: true, data: { ok: false, reason: "invalid" } } as const;
/** The answer when the request never arrived: "something went wrong". */
const NOT_SENT: ActionResult<CodeAnswer> = {
  ok: false,
  error: { code: "server_error", message: "" },
};

/** The code typed in this form, and its field, to take the focus back when it is wrong. */
function typedIn(form: HTMLFormElement): { code: string; field: HTMLElement | null } {
  const field = form.elements.namedItem("code");
  const input = field instanceof HTMLInputElement ? field : null;
  return { code: input?.value ?? "", field: input };
}

/** The answer to show; a problem gives the field the focus back. */
function shownAnswer(outcome: CodeOutcome, field: HTMLElement | null): Answer {
  if ("accepted" in outcome) return { problem: "", accepted: outcome.accepted };
  field?.focus();
  return { problem: outcome.problem, accepted: null };
}

/**
 * A Partner Code form (story 4), in the pop-up or in Settings: checked here first with the
 * server's own schema (nothing empty is sent), then sent; the answer is the Consultancy's name or
 * what to do, said under the field, which takes the focus so the Student can correct it.
 */
export function usePartnerCode(send: SendCode, place: CodePlace): PartnerCodeForm {
  const [pending, startTransition] = useTransition();
  const [answer, setAnswer] = useState<Answer>({ problem: "", accepted: null });
  const show = (result: ActionResult<CodeAnswer>, field: HTMLElement | null): void => {
    setAnswer(shownAnswer(answerOf(result, place), field));
  };
  return {
    ...answer,
    pending,
    submit: (event) => {
      event.preventDefault();
      const { code, field } = typedIn(event.currentTarget);
      if (!partnerCodeEntry.check({ code }).ok) {
        show(INVALID, field);
        return;
      }
      startTransition(async () => {
        show(await send({ code }).catch(() => NOT_SENT), field);
      });
    },
  };
}
