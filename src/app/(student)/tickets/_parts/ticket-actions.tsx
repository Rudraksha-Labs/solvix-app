"use client";

import { Check, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode, type SyntheticEvent } from "react";

import { Button } from "@/components/form/button";
import { TextArea } from "@/components/form/text-area";
import type { ActionResult } from "@/lib/entry/server";
import { replyForm, TEXT_MAX } from "@/lib/forms/support";

import styles from "./tickets.module.css";
import { TICKET_WORDS } from "./words";

/**
 * A ticket's actions for its Student (ticket 41; story 170): "Add a reply" and "This is fixed"
 * while it is not resolved, "Reopen" once it is. The server checks each again; the page then
 * shows the ticket as it is now.
 */

type Outcome = { readonly ok: true } | { readonly ok: false; readonly reason: string };
type Act<I> = (input: I) => Promise<ActionResult<Outcome>>;

export type TicketActs = {
  readonly reply: Act<{ readonly ticketId: string; readonly text: string }>;
  readonly fixed: Act<{ readonly ticketId: string }>;
  readonly reopen: Act<{ readonly ticketId: string }>;
};

function problemOf(result: ActionResult<Outcome> | null): string | null {
  if (result === null) return TICKET_WORDS.failed;
  if (!result.ok) return result.error.message;
  return result.data.ok ? null : TICKET_WORDS.refused;
}

type ActState = { readonly busy: boolean; readonly problem: string | null };

function useAct() {
  const router = useRouter();
  const [state, setState] = useState<ActState>({ busy: false, problem: null });
  const run = async (send: () => Promise<ActionResult<Outcome>>): Promise<boolean> => {
    setState({ busy: true, problem: null });
    const problem = problemOf(await send().catch(() => null));
    setState({ busy: false, problem });
    if (problem === null) router.refresh();
    return problem === null;
  };
  return { ...state, run };
}

function Problem({ problem }: Readonly<{ problem: string | null }>): ReactNode {
  return problem === null ? null : (
    <p className={styles["err"]} role="alert">
      {problem}
    </p>
  );
}

function Reopen({ ticketId, acts }: Readonly<{ ticketId: string; acts: TicketActs }>) {
  const act = useAct();
  return (
    <div className={styles["acts"]}>
      <Problem problem={act.problem} />
      <Button
        variant="ghost"
        small
        disabled={act.busy}
        onClick={() => void act.run(() => acts.reopen({ ticketId }))}
      >
        <RotateCcw aria-hidden="true" strokeWidth={2.4} />
        {TICKET_WORDS.reopen}
      </Button>
    </div>
  );
}

function ReplyActs({
  ticketId,
  acts,
  act,
}: Readonly<{ ticketId: string; acts: TicketActs; act: ReturnType<typeof useAct> }>): ReactNode {
  return (
    <div className={styles["acts"]}>
      <Button
        variant="ghost"
        small
        disabled={act.busy}
        onClick={() => void act.run(() => acts.fixed({ ticketId }))}
      >
        <Check aria-hidden="true" strokeWidth={2.6} />
        {TICKET_WORDS.fixed}
      </Button>
      <Button type="submit" small disabled={act.busy}>
        {act.busy ? TICKET_WORDS.sending : TICKET_WORDS.sendReply}
      </Button>
    </div>
  );
}

type Reply = { readonly text: string; readonly error: string | undefined };

function ReplyForm({ ticketId, acts }: Readonly<{ ticketId: string; acts: TicketActs }>) {
  const act = useAct();
  const [reply, setReply] = useState<Reply>({ text: "", error: undefined });
  const onSubmit = (event: SyntheticEvent): void => {
    event.preventDefault();
    const checked = replyForm.check({ ticketId, text: reply.text });
    setReply((was) => ({ ...was, error: checked.ok ? undefined : "Write your reply first." }));
    if (!checked.ok) return;
    void act
      .run(() => acts.reply({ ticketId, text: reply.text }))
      .then((ok) => {
        if (ok) setReply({ text: "", error: undefined });
      });
  };
  return (
    <form className={styles["reply"]} onSubmit={onSubmit} noValidate>
      <TextArea
        {...{ id: "tk-reply", label: TICKET_WORDS.reply, rows: 3, maxLength: TEXT_MAX }}
        placeholder={TICKET_WORDS.replyHint}
        value={reply.text}
        error={reply.error}
        onChange={(event) => {
          setReply({ text: event.currentTarget.value, error: undefined });
        }}
      />
      <Problem problem={act.problem} />
      <ReplyActs ticketId={ticketId} acts={acts} act={act} />
    </form>
  );
}

export function TicketActions({
  ticketId,
  resolved,
  acts,
}: Readonly<{ ticketId: string; resolved: boolean; acts: TicketActs }>): ReactNode {
  return resolved ? (
    <Reopen ticketId={ticketId} acts={acts} />
  ) : (
    <ReplyForm ticketId={ticketId} acts={acts} />
  );
}
