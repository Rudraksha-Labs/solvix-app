import { ArrowRight, CircleCheck, CircleX, Clock, Lock } from "lucide-react";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/form/button";
import { TierBadge, TIERS_PAGE } from "@/components/ui/tier-badge";
import { dateWords } from "@/lib/time";
import type { StudentLink } from "@/modules/consultancies";

import { sendMyPartnerCode } from "../../_partner-code/actions";
import { PartnerCodeForm } from "../../_partner-code/partner-code-form";
import { settingsLead, trialBegins, type TrialOffer } from "../../_partner-code/words";
import { daysLeftWords, endedLine } from "../../_components/trial-words";
import styles from "./settings.module.css";

/**
 * Settings › Consultancy (story 19; prototype: Settings, Consultancy): the Student's Consultancy
 * Link as it stands. Waiting for approval, with the Consultancy and code; linked, which cannot be
 * changed, with the Trial while it runs or once it ended (ticket 15); not approved, with the
 * Admin's reason; or, with none, a box to add a Partner Code: the way back for a Student who
 * skipped the pop-up. The Trial is promised only to a Student who can have one (`offer`).
 */

/** The Trial the link gave, as Settings shows it; "ended" only while the Student is not paying. */
export type LinkedTrial =
  | {
      readonly state: "running";
      readonly tierName: string;
      readonly rank: 1 | 2;
      readonly days: number;
      readonly daysLeft: number;
      readonly endsAt: Date;
    }
  | { readonly state: "ended"; readonly tierName: string; readonly days: number };

type Props = {
  readonly link: StudentLink | null;
  readonly offer: TrialOffer | null;
  /** The Tier the Student is on meanwhile, from Settings. */
  readonly tierName: string;
  /** The free Tier's name, from Settings. */
  readonly freeTier: string;
  readonly trial: LinkedTrial | null;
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

function Waiting({
  link,
  offer,
  tierName,
}: Readonly<Pick<Props, "offer" | "tierName"> & { link: StudentLink }>) {
  return (
    <>
      <span className={styles["tag"]} data-tone="warn">
        <Clock aria-hidden="true" strokeWidth={2.6} />
        Waiting for approval
      </span>
      <Facts link={link} when={["Sent", link.askedAt]} />
      <p className={styles["muted"]}>
        Your link to {link.consultancy} is waiting for an Admin to approve it. You are on {tierName}{" "}
        meanwhile.{trialBegins(offer)}
      </p>
    </>
  );
}

function TrialShown({ trial, freeTier }: Readonly<{ trial: LinkedTrial; freeTier: string }>) {
  if (trial.state === "ended")
    return <p className={styles["muted"]}>{endedLine(trial, freeTier)}</p>;
  return (
    <div className={styles["trial"]} data-m={trial.rank === 2 ? "gold" : "brand"}>
      <span className={styles["row"]}>
        <TierBadge tier={{ name: trial.tierName, rank: trial.rank, trial: true }} />
        <b>{daysLeftWords(trial)}</b>
      </span>
      <span className={styles["muted"]}>
        It ends on {dateWords(trial.endsAt)}. After that you are on {freeTier} unless you send a
        Premium Request.
      </span>
      <ButtonLink href={TIERS_PAGE} variant="ghost" className={styles["start"]}>
        See the Tiers
        <ArrowRight aria-hidden="true" strokeWidth={2.6} />
      </ButtonLink>
    </div>
  );
}

function Linked({
  link,
  trial,
  freeTier,
}: Readonly<Pick<Props, "trial" | "freeTier"> & { link: StudentLink }>) {
  return (
    <>
      <span className={styles["tag"]} data-tone="ok">
        <CircleCheck aria-hidden="true" strokeWidth={2.6} />
        Linked
      </span>
      <Facts link={link} when={["Linked on", link.decidedAt ?? link.askedAt]} />
      {trial === null ? null : <TrialShown trial={trial} freeTier={freeTier} />}
      <p className={styles["locked"]}>
        <Lock aria-hidden="true" strokeWidth={2.4} />
        This link cannot be changed once it is made.
      </p>
    </>
  );
}

function NotApproved({ link, offer }: Readonly<{ link: StudentLink; offer: TrialOffer | null }>) {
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
        You can enter a Partner Code again. An Admin will check it.{trialBegins(offer)}
      </p>
      <PartnerCodeForm send={sendMyPartnerCode} />
    </>
  );
}

export function ConsultancyLinkShown({
  link,
  offer,
  tierName,
  freeTier,
  trial,
}: Readonly<Props>): ReactNode {
  if (link === null)
    return (
      <>
        <p>{settingsLead(offer)}</p>
        <PartnerCodeForm send={sendMyPartnerCode} />
      </>
    );
  if (link.state === "waiting") return <Waiting link={link} offer={offer} tierName={tierName} />;
  if (link.state === "approved") return <Linked link={link} trial={trial} freeTier={freeTier} />;
  return <NotApproved link={link} offer={offer} />;
}
