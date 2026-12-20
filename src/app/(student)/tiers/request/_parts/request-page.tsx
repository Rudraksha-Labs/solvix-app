import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/form/button";
import { TIERS_PATH } from "@/lib/forms/premium";

import type { RequestView, WaitingShown } from "../../_parts/request-view";
import { EarlierRequests } from "./earlier";
import { HowToPay } from "./how-to-pay";
import { RequestForm, type SendAction } from "./request-form";
import styles from "./request.module.css";
import { Ticket } from "./ticket";
import { Track, type TrackStep } from "./track";
import { WaitingCard, type CancelAction } from "./waiting-card";

/**
 * The Premium Request page (ticket 37; stories 155 to 157; decision 64: a page of its own, with
 * a way back to the Tiers; prototype: Premium Request): the form beside how to pay and where it
 * is, how to pay coming first on a phone (decision 241); the request while it waits; or a line
 * when there is nothing to ask for. Earlier requests follow. It shows what the server decided.
 */

function lastStep(upgrade: { readonly name: string; readonly keepsEnd: string } | null): TrackStep {
  return upgrade === null
    ? {
        title: "Tier switched on",
        line: "Your Premium Period starts when it is approved",
        step: "todo",
      }
    : { title: `${upgrade.name} switched on`, line: upgrade.keepsEnd, step: "todo" };
}

function formSteps(
  upgrade: { readonly name: string; readonly keepsEnd: string } | null,
): TrackStep[] {
  return [
    { title: "Sent", line: "You send your proof", step: "todo" },
    { title: "Checked by an Admin", line: "By hand, usually within a day", step: "todo" },
    lastStep(upgrade),
  ];
}

function waitingSteps(request: WaitingShown): TrackStep[] {
  const upgrade =
    request.keepsEnd === null
      ? null
      : { name: request.tierName, keepsEnd: `Same end date, ${request.keepsEnd}` };
  return [
    { title: "Sent", line: request.sent, step: "done" },
    { title: "Checked by an Admin", line: "Happening now, usually within a day", step: "doing" },
    lastStep(upgrade),
  ];
}

function Waiting({
  request,
  cancel,
}: Readonly<{ request: WaitingShown; cancel: CancelAction }>): ReactNode {
  const stamp = { big: "···", small: "waiting" };
  const eyebrow =
    request.kind === "upgrade" ? `Upgrade from ${request.fromName}` : "Premium Request";
  return (
    <div className={styles["grid"]}>
      <Ticket
        rank={request.rank}
        eyebrow={eyebrow}
        name={request.tierName}
        amount={request.amount}
        stamp={stamp}
      />
      <WaitingCard request={request} cancel={cancel} />
      <div className={styles["side"]}>
        <Track steps={waitingSteps(request)} />
      </div>
    </div>
  );
}

function Nothing({ line }: Readonly<{ line: string }>): ReactNode {
  return (
    <section className={styles["card"]}>
      <h1>Nothing to send now</h1>
      <p>{line}</p>
      <ButtonLink href={TIERS_PATH} variant="ghost">
        See the Tiers
      </ButtonLink>
    </section>
  );
}

function Main({
  view,
  send,
  cancel,
}: Readonly<{ view: RequestView; send: SendAction; cancel: CancelAction }>): ReactNode {
  if (view.state === "waiting") return <Waiting request={view.request} cancel={cancel} />;
  if (view.state === "nothing") return <Nothing line={view.line} />;
  const { upgrade } = view;
  return (
    <RequestForm
      upgrade={upgrade}
      choices={view.choices}
      chosen={view.chosen}
      rejected={view.rejected}
      send={send}
      pay={
        <HowToPay instructions={view.instructions} payLine={view.payLine} methods={view.methods} />
      }
    >
      <Track
        steps={formSteps(
          upgrade === null ? null : { name: upgrade.name, keepsEnd: upgrade.keepsEnd },
        )}
      />
    </RequestForm>
  );
}

export function RequestPageView(
  props: Readonly<{ view: RequestView; send: SendAction; cancel: CancelAction }>,
): ReactNode {
  return (
    <div className={styles["page"]}>
      <Link href={TIERS_PATH} className={styles["back"]}>
        <ArrowLeft aria-hidden="true" strokeWidth={2.6} />
        Tiers
      </Link>
      <Main {...props} />
      <EarlierRequests rows={props.view.earlier} />
    </div>
  );
}
