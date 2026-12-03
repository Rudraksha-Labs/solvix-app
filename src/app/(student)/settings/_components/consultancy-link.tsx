import { CircleCheck, CircleX, Clock, Lock } from "lucide-react";
import type { ReactNode } from "react";

import { dateWords } from "@/lib/time";
import type { StudentLink } from "@/modules/consultancies";

import { sendMyPartnerCode } from "../../_partner-code/actions";
import { PartnerCodeForm } from "../../_partner-code/partner-code-form";
import { settingsLead, trialWords, type TrialOffer } from "../../_partner-code/words";
import styles from "./settings.module.css";

/**
 * Settings › Consultancy (story 19; prototype: Settings, Consultancy): the Student's Consultancy
 * Link as it stands. Waiting for approval, with the Consultancy and code; linked, which cannot be
 * changed; not approved, with the Admin's reason (ticket 15 decides links); or, with none, a box
 * to add a Partner Code: the way back for a Student who skipped the pop-up.
 */

type Props = {
  readonly link: StudentLink | null;
  readonly offer: TrialOffer;
  /** The Tier the Student is on meanwhile, from Settings. */
  readonly tierName: string;
};

function Facts({ link, when }: Readonly<{ link: StudentLink; when?: [string, Date] }>) {
  return (
    <dl className={styles["kv"]}>
      <dt>Consultancy</dt>
      <dd>{link.consultancy}</dd>
      <dt>Partner Code</dt>
      <dd className={styles["codeValue"]}>{link.partnerCode}</dd>
      {when === undefined ? null : (
        <>
          <dt>{when[0]}</dt>
          <dd>{dateWords(when[1])}</dd>
        </>
      )}
    </dl>
  );
}

function Waiting({ link, offer, tierName }: Readonly<Props & { link: StudentLink }>) {
  return (
    <>
      <span className={styles["tag"]} data-tone="warn">
        <Clock aria-hidden="true" strokeWidth={2.6} />
        Waiting for approval
      </span>
      <Facts link={link} when={["Sent", link.askedAt]} />
      <p className={styles["muted"]}>
        Your link to {link.consultancy} is waiting for an Admin to approve it. You are on {tierName}{" "}
        meanwhile. Your {trialWords(offer)} begins when it is approved.
      </p>
    </>
  );
}

function Linked({ link }: Readonly<{ link: StudentLink }>) {
  return (
    <>
      <span className={styles["tag"]} data-tone="ok">
        <CircleCheck aria-hidden="true" strokeWidth={2.6} />
        Linked
      </span>
      <Facts link={link} when={["Linked on", link.decidedAt ?? link.askedAt]} />
      <p className={styles["locked"]}>
        <Lock aria-hidden="true" strokeWidth={2.4} />
        This link cannot be changed once it is made.
      </p>
    </>
  );
}

function NotApproved({ link, offer }: Readonly<{ link: StudentLink; offer: TrialOffer }>) {
  return (
    <>
      <span className={styles["tag"]} data-tone="bad">
        <CircleX aria-hidden="true" strokeWidth={2.6} />
        Not approved
      </span>
      <Facts link={link} />
      {link.reason === null ? null : (
        <div className={styles["why"]}>
          <b>Why it was not approved</b>
          <span>{link.reason}</span>
        </div>
      )}
      <p className={styles["muted"]}>
        You can enter a Partner Code again. An Admin will check it. Your {trialWords(offer)} begins
        when it is approved.
      </p>
      <PartnerCodeForm send={sendMyPartnerCode} />
    </>
  );
}

export function ConsultancyLinkShown({ link, offer, tierName }: Readonly<Props>): ReactNode {
  if (link === null)
    return (
      <>
        <p>{settingsLead(offer)}</p>
        <PartnerCodeForm send={sendMyPartnerCode} />
      </>
    );
  if (link.state === "waiting") return <Waiting link={link} offer={offer} tierName={tierName} />;
  if (link.state === "approved") return <Linked link={link} />;
  return <NotApproved link={link} offer={offer} />;
}
