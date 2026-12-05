"use client";

import { CircleCheck, Clock, Check, RotateCcw, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode, type SubmitEvent } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button } from "@/components/form/button";
import { TextArea } from "@/components/form/text-area";
import type { FormState } from "@/lib/entry/server";
import { NOTE_MAX, replyForm, resolveNote, TEXT_MAX, type TicketStatus } from "@/lib/forms/support";
import type { ChangeResult } from "@/modules/support";

import { useAdminAction } from "../../consultancies/_parts/use-admin-action";
import {
  markTicketInProgressAction,
  reopenTicketAction,
  replyToTicketAction,
  resolveTicketAction,
} from "../actions";
import styles from "./support.module.css";
import { saidWords, SUPPORT_WORDS, type SupportAct } from "./words";

/**
 * Replying and changing a ticket's status (story 255; prototype: Admin, Support): "Reply to …"
 * with "Mark in progress" (on an Open ticket), "Resolve" (with a note, in a dialog) and "Send
 * reply"; once resolved, the note and "Reopen". The server checks each again; the page then shows
 * the ticket as it is now, and a toast says the Student is told.
 */

export type TicketForActions = {
  readonly id: string;
  readonly number: number;
  readonly numberText: string;
  readonly status: TicketStatus;
  readonly student: string;
  readonly resolved: { readonly line: string; readonly note: string | null } | null;
};

type Answer = ChangeResult | { readonly problem: "not-found" };
type Action = (previous: FormState<Answer>, data: FormData) => Promise<FormState<Answer>>;

const ACTIONS: Readonly<Record<SupportAct, Action>> = {
  reply: replyToTicketAction,
  "in-progress": markTicketInProgressAction,
  resolve: resolveTicketAction,
  reopen: reopenTicketAction,
};

function useSupportAct(act: SupportAct, ticket: TicketForActions, onDone?: () => void) {
  const router = useRouter();
  return useAdminAction(
    ACTIONS[act],
    (answer) => saidWords(act, { number: ticket.number, student: ticket.student }, answer),
    (_answer, ok) => {
      if (!ok) return;
      onDone?.();
      router.refresh();
    },
  );
}

function formOf(values: Record<string, string>): FormData {
  const data = new FormData();
  Object.entries(values).forEach(([name, value]) => {
    data.set(name, value);
  });
  return data;
}

function ResolveFooter({
  pending,
  onClose,
}: Readonly<{ pending: boolean; onClose: () => void }>): ReactNode {
  return (
    <>
      <Button variant="ghost" small onClick={onClose} disabled={pending}>
        Cancel
      </Button>
      <Button variant="ink" small type="submit" form="sp-resolve" disabled={pending}>
        {pending ? "Resolving…" : SUPPORT_WORDS.resolve}
      </Button>
    </>
  );
}

function ResolveDialog({
  ticket,
  onClose,
}: Readonly<{ ticket: TicketForActions; onClose: () => void }>): ReactNode {
  const [error, setError] = useState<string | undefined>(undefined);
  const resolve = useSupportAct("resolve", ticket, onClose);
  const submit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const checked = resolveNote.safeParse(data.get("note") ?? "");
    setError(checked.success ? undefined : SUPPORT_WORDS.noteNeeded);
    if (checked.success) resolve.send(data);
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={`Resolve ${ticket.numberText}`}
      footer={<ResolveFooter pending={resolve.pending} onClose={onClose} />}
    >
      <form id="sp-resolve" className={styles["form"]} noValidate onSubmit={submit}>
        <input type="hidden" name="ticketId" value={ticket.id} />
        <TextArea
          {...{ id: "sp-note", name: "note", label: SUPPORT_WORDS.note, rows: 3 }}
          maxLength={NOTE_MAX}
          error={error}
          aria-describedby="sp-note-hint"
        />
        <span id="sp-note-hint" className={styles["hint"]}>
          {`${ticket.student} sees this, signed “Solvix Support”.`}
        </span>
      </form>
    </Dialog>
  );
}

function InProgressButton({
  ticket,
  busy,
}: Readonly<{ ticket: TicketForActions; busy: boolean }>): ReactNode {
  const progress = useSupportAct("in-progress", ticket);
  return (
    <Button
      variant="ghost"
      small
      disabled={busy || progress.pending}
      onClick={() => {
        progress.send(formOf({ ticketId: ticket.id }));
      }}
    >
      <Clock aria-hidden="true" strokeWidth={2.4} />
      {SUPPORT_WORDS.markInProgress}
    </Button>
  );
}

function StatusButtons({
  ticket,
  busy,
}: Readonly<{ ticket: TicketForActions; busy: boolean }>): ReactNode {
  const [resolving, setResolving] = useState(false);
  return (
    <>
      {ticket.status === "open" ? <InProgressButton ticket={ticket} busy={busy} /> : null}
      <Button
        variant="ghost"
        small
        disabled={busy}
        onClick={() => {
          setResolving(true);
        }}
      >
        <Check aria-hidden="true" strokeWidth={2.6} />
        {SUPPORT_WORDS.resolve}
      </Button>
      {resolving ? (
        <ResolveDialog
          ticket={ticket}
          onClose={() => {
            setResolving(false);
          }}
        />
      ) : null}
    </>
  );
}

type Reply = { readonly text: string; readonly error: string | undefined };

function ReplyForm({ ticket }: Readonly<{ ticket: TicketForActions }>): ReactNode {
  const [reply, setReply] = useState<Reply>({ text: "", error: undefined });
  const send = useSupportAct("reply", ticket, () => {
    setReply({ text: "", error: undefined });
  });
  const onSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const ok = replyForm.check({ ticketId: ticket.id, text: reply.text }).ok;
    setReply((was) => ({ ...was, error: ok ? undefined : SUPPORT_WORDS.writeReply }));
    if (ok) send.send(formOf({ ticketId: ticket.id, text: reply.text }));
  };
  return (
    <form className={styles["reply"]} onSubmit={onSubmit} noValidate>
      <TextArea
        {...{ id: "sp-reply", label: `Reply to ${ticket.student}`, rows: 3, maxLength: TEXT_MAX }}
        value={reply.text}
        error={reply.error}
        onChange={(event) => {
          setReply({ text: event.currentTarget.value, error: undefined });
        }}
      />
      <p className={styles["signed"]}>{SUPPORT_WORDS.signed}</p>
      <div className={styles["acts"]}>
        <StatusButtons ticket={ticket} busy={send.pending} />
        <Button type="submit" variant="ink" small disabled={send.pending}>
          <Send aria-hidden="true" strokeWidth={2.4} />
          {send.pending ? SUPPORT_WORDS.sending : SUPPORT_WORDS.sendReply}
        </Button>
      </div>
    </form>
  );
}

function Resolved({ ticket }: Readonly<{ ticket: TicketForActions }>): ReactNode {
  const reopen = useSupportAct("reopen", ticket);
  const { resolved } = ticket;
  return (
    <>
      {resolved === null ? null : (
        <p className={styles["resolved"]} role="note">
          <CircleCheck aria-hidden="true" strokeWidth={2.4} />
          <span>
            <b>{resolved.line}</b>
            {resolved.note === null || resolved.note === "" ? "." : `: ${resolved.note}`}
          </span>
        </p>
      )}
      <div className={styles["acts"]}>
        <Button
          variant="ghost"
          small
          disabled={reopen.pending}
          onClick={() => {
            reopen.send(formOf({ ticketId: ticket.id }));
          }}
        >
          <RotateCcw aria-hidden="true" strokeWidth={2.4} />
          {SUPPORT_WORDS.reopen}
        </Button>
      </div>
    </>
  );
}

export function TicketActions({ ticket }: Readonly<{ ticket: TicketForActions }>): ReactNode {
  return ticket.status === "resolved" ? (
    <Resolved ticket={ticket} />
  ) : (
    <ReplyForm ticket={ticket} />
  );
}
