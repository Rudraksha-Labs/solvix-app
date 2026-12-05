"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button, ButtonLink } from "@/components/form/button";
import { TierBadge } from "@/components/ui/tier-badge";
import type { ActionResult } from "@/lib/entry/server";

import type { WaitingShown } from "../../_parts/request-view";
import styles from "./request.module.css";

/**
 * The request while it waits (story 157; prototype: Premium Request, waiting): when it was sent,
 * the Tier asked for, the amount and the proof (opened only for its Student), and a way to
 * cancel it, asked once in a dialog with the safe choice first (DS-18).
 */

export type CancelAction = (input: {
  readonly requestId: string;
}) => Promise<ActionResult<{ readonly ok: boolean }>>;

/** "Today, 11:05" inside a sentence: "today, 11:05". */
const inSentence = (words: string): string => words.charAt(0).toLowerCase() + words.slice(1);

function Lines({ request }: Readonly<{ request: WaitingShown }>): ReactNode {
  const upgrade = request.kind === "upgrade";
  return (
    <>
      <h2>
        {upgrade
          ? `Your upgrade to ${request.tierName} is waiting for approval`
          : "Waiting for approval"}
      </h2>
      <p>
        {upgrade ? "Your upgrade request" : `Your request for ${request.tierName}`} was sent{" "}
        {inSentence(request.sent)}. An Admin checks each payment by hand, usually within a day.{" "}
        {upgrade
          ? `You keep ${request.fromName} meanwhile.`
          : `You can keep using ${request.fromName} meanwhile.`}
      </p>
    </>
  );
}

function Facts({ request }: Readonly<{ request: WaitingShown }>): ReactNode {
  return (
    <dl className={styles["kv"]}>
      <dt>Tier asked for</dt>
      <dd>
        <TierBadge tier={{ name: request.tierName, rank: request.rank }} />
      </dd>
      <dt>Amount</dt>
      <dd>{request.amount}</dd>
      <dt>Sent</dt>
      <dd>{request.sent}</dd>
      <dt>Proof</dt>
      <dd>
        <a
          href={`/api/premium-requests/${request.id}/proof`}
          target="_blank"
          rel="noopener noreferrer"
        >
          See your proof
        </a>
      </dd>
      {request.keepsEnd === null ? null : (
        <>
          <dt>Premium Period</dt>
          <dd>Keeps its end date, {request.keepsEnd}</dd>
        </>
      )}
    </dl>
  );
}

type Asking = "closed" | "asking" | "cancelling" | "failed";

function AskCancel({
  state,
  close,
  confirm,
}: Readonly<{ state: Asking; close: () => void; confirm: () => void }>): ReactNode {
  const busy = state === "cancelling";
  return (
    <Dialog
      open={state === "asking" || busy}
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
      title="Cancel this request?"
      student
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Keep it
          </Button>
          <Button variant="danger" disabled={busy} onClick={confirm}>
            {busy ? "Cancelling…" : "Cancel request"}
          </Button>
        </>
      }
    >
      <p>Your Premium Request will be withdrawn. You can send a new one at any time.</p>
    </Dialog>
  );
}

function useCancel(request: WaitingShown, cancel: CancelAction) {
  const router = useRouter();
  const [state, setState] = useState<Asking>("closed");
  const confirm = async (): Promise<void> => {
    setState("cancelling");
    const done = await cancel({ requestId: request.id }).then(
      (result) => result.ok && result.data.ok,
      () => false,
    );
    setState(done ? "closed" : "failed");
    router.refresh();
  };
  return { state, setState, confirm };
}

export function WaitingCard({
  request,
  cancel,
}: Readonly<{ request: WaitingShown; cancel: CancelAction }>): ReactNode {
  const { state, setState, confirm } = useCancel(request, cancel);
  return (
    <section className={`${styles["card"] ?? ""} ${styles["statebox"] ?? ""}`} aria-live="polite">
      <Lines request={request} />
      <Facts request={request} />
      <div className={styles["row"]}>
        <ButtonLink href="/tests">Open the Tests</ButtonLink>
        <Button
          variant="ghost"
          onClick={() => {
            setState("asking");
          }}
        >
          Cancel this request
        </Button>
      </div>
      {state === "failed" ? (
        <p className={styles["err"]} role="alert">
          The request could not be cancelled. It may have been decided already; the page shows it
          now.
        </p>
      ) : null}
      <AskCancel
        state={state}
        close={() => {
          setState("closed");
        }}
        confirm={() => void confirm()}
      />
    </section>
  );
}
