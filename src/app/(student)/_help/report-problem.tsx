"use client";

import { ArrowRight, Check } from "lucide-react";
import { useState, type ReactNode, type SyntheticEvent } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button, ButtonLink } from "@/components/form/button";
import type { ActionResult } from "@/lib/entry/server";
import {
  TEXT_MIN,
  TEXT_TOO_SHORT,
  ticketHref,
  type SupportSubject,
  type TicketContext,
} from "@/lib/forms/support";

import styles from "./help.module.css";
import {
  QuestionChoice,
  ScreenshotField,
  SubjectChips,
  WhatHappened,
  type Problems,
} from "./report-fields";
import { screenshotProblem, sendScreenshot } from "./screenshot";
import { browserWords, HELP_WORDS, sentWords, slowDownWords } from "./words";

/**
 * "Report a problem" (ticket 41; stories 166 to 168; design system 10.19; prototype: the Help
 * panel): a sheet on a phone, a panel above the Help button on a computer. What it is about,
 * what happened, the question on a Result, an optional screenshot; "Cancel" and "Send" in one
 * row. The page, the Attempt or Test, the question and the device go with it unseen; the server
 * keeps a Test or question only when it is the Student's own. Sent: the ticket's number and "See
 * my tickets". Escape closes it; focus goes back to what opened it.
 */

/** Where the report is sent from, as the page knows it. */
export type HelpSpotValue = {
  readonly subject?: SupportSubject | null | undefined;
  readonly attemptId?: string | undefined;
  readonly testId?: string | undefined;
  /** How many questions the Result lists for "Which question?"; 0 for none. */
  readonly questions?: number | undefined;
};

export type OpenOutcome =
  | { readonly ok: true; readonly ticketId: string; readonly number: number }
  | { readonly ok: false; readonly reason: "invalid" | "no-screenshot" }
  | { readonly ok: false; readonly reason: "slow-down"; readonly retryAfterSeconds: number };

export type SendTicket = (input: {
  readonly subject: SupportSubject;
  readonly text: string;
  readonly screenshotId?: string;
  readonly context: TicketContext;
}) => Promise<ActionResult<OpenOutcome>>;

type Entry = {
  readonly subject: SupportSubject | null;
  readonly text: string;
  readonly question: string;
  readonly file: File | null;
};

function contextOf(spot: HelpSpotValue, question: string): TicketContext {
  return {
    page: window.location.pathname,
    ...(spot.attemptId === undefined ? {} : { attemptId: spot.attemptId }),
    ...(spot.testId === undefined ? {} : { testId: spot.testId }),
    ...(question === "" ? {} : { question: Number(question) }),
    browser: browserWords(navigator.userAgent),
    width: Math.round(window.innerWidth),
  };
}

/** What to put right before sending, or nothing. */
function entryProblems(entry: Entry): Problems {
  const subject = entry.subject === null ? "Choose what it is about." : undefined;
  const text = entry.text.trim().length < TEXT_MIN ? TEXT_TOO_SHORT : undefined;
  const file = screenshotProblem(entry.file) ?? undefined;
  return {
    ...(subject === undefined ? {} : { subject }),
    ...(text === undefined ? {} : { text }),
    ...(file === undefined ? {} : { file }),
  };
}

function outcomeProblems(result: ActionResult<OpenOutcome> | null): Problems | number {
  if (result === null) return { form: HELP_WORDS.failed };
  if (!result.ok) return { form: HELP_WORDS.refused };
  const outcome = result.data;
  if (outcome.ok) return outcome.number;
  if (outcome.reason === "slow-down") return { form: slowDownWords(outcome.retryAfterSeconds) };
  if (outcome.reason === "no-screenshot") return { file: HELP_WORDS.noScreenshot };
  return { form: HELP_WORDS.refused };
}

/** Checks and sends the screenshot, then the report; answers the ticket's number or problems. */
async function sendAll(send: SendTicket, spot: HelpSpotValue, entry: Entry) {
  const problems = entryProblems(entry);
  if (Object.keys(problems).length > 0 || entry.subject === null) return problems;
  const shot = entry.file === null ? null : await sendScreenshot(entry.file);
  if (shot !== null && !shot.ok) return { file: shot.problem };
  const input = {
    ...{ subject: entry.subject, text: entry.text, context: contextOf(spot, entry.question) },
    ...(shot === null ? {} : { screenshotId: shot.screenshotId }),
  };
  return outcomeProblems(await send(input).catch(() => null));
}

type FormState = {
  readonly entry: Entry;
  readonly busy: boolean;
  readonly problems: Problems;
  readonly sent: number | null;
};

function useReport(send: SendTicket, spot: HelpSpotValue) {
  const [state, setState] = useState<FormState>({
    entry: { subject: spot.subject ?? null, text: "", question: "", file: null },
    ...{ busy: false, problems: {}, sent: null },
  });
  const change = (patch: Partial<Entry>): void => {
    setState((was) => ({ ...was, entry: { ...was.entry, ...patch } }));
  };
  const onSubmit = (event: SyntheticEvent): void => {
    event.preventDefault();
    setState((was) => ({ ...was, busy: true, problems: {} }));
    void sendAll(send, spot, state.entry).then((answer) => {
      setState((was) =>
        typeof answer === "number"
          ? { ...was, busy: false, sent: answer }
          : { ...was, busy: false, problems: answer },
      );
    });
  };
  return { state, change, onSubmit };
}

function Sent({ number, close }: Readonly<{ number: number; close: () => void }>): ReactNode {
  return (
    <>
      <div className={styles["done"]} role="status">
        <span className={styles["ok"]} aria-hidden="true">
          <Check strokeWidth={3} />
        </span>
        <p>
          <b>Sent.</b> {sentWords(number)}
        </p>
      </div>
      <div className={styles["acts"]}>
        <Button variant="ghost" small onClick={close}>
          {HELP_WORDS.close}
        </Button>
        <ButtonLink href={ticketHref(number)} data-small="true" onClick={close}>
          {HELP_WORDS.seeTickets}
          <ArrowRight aria-hidden="true" strokeWidth={2.4} />
        </ButtonLink>
      </div>
    </>
  );
}

type Change = (patch: Partial<Entry>) => void;

function Fields({
  state,
  questions,
  change,
}: Readonly<{ state: FormState; questions: number; change: Change }>): ReactNode {
  const { entry, problems } = state;
  return (
    <>
      <SubjectChips
        chosen={entry.subject}
        problem={problems.subject}
        choose={(subject) => {
          change({ subject });
        }}
      />
      <WhatHappened
        text={entry.text}
        problem={problems.text}
        write={(text) => {
          change({ text });
        }}
      />
      {questions > 0 ? (
        <QuestionChoice
          questions={questions}
          chosen={entry.question}
          choose={(question) => {
            change({ question });
          }}
        />
      ) : null}
      <ScreenshotField
        problem={problems.file}
        pick={(file) => {
          change({ file });
        }}
      />
    </>
  );
}

function ReportForm({
  send,
  spot,
  close,
}: Readonly<{ send: SendTicket; spot: HelpSpotValue; close: () => void }>): ReactNode {
  const { state, change, onSubmit } = useReport(send, spot);
  if (state.sent !== null) return <Sent number={state.sent} close={close} />;
  return (
    <form className={styles["form"]} onSubmit={onSubmit} noValidate>
      <Fields state={state} questions={spot.questions ?? 0} change={change} />
      {state.problems.form === undefined ? null : (
        <p className={styles["err"]} role="alert">
          {state.problems.form}
        </p>
      )}
      <div className={styles["acts"]}>
        <Button variant="ghost" small onClick={close}>
          {HELP_WORDS.cancel}
        </Button>
        <Button type="submit" small disabled={state.busy}>
          {state.busy ? HELP_WORDS.sending : HELP_WORDS.send}
        </Button>
      </div>
    </form>
  );
}

export type ReportProblemProps = {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly spot: HelpSpotValue;
  readonly send: SendTicket;
  /** Inside a running test: nothing moves (11.4). */
  readonly still?: boolean;
  readonly onCloseAutoFocus?: ((event: Event) => void) | undefined;
};

export function ReportProblem(props: Readonly<ReportProblemProps>): ReactNode {
  const close = (): void => {
    props.onOpenChange(false);
  };
  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={HELP_WORDS.title}
      sheet
      help
      student
      still={props.still ?? false}
      onCloseAutoFocus={props.onCloseAutoFocus}
    >
      {props.open ? <ReportForm send={props.send} spot={props.spot} close={close} /> : null}
    </Dialog>
  );
}
