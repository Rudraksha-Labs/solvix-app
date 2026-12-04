import { Lock, MailCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import type { StartFacts } from "@/modules/attempts";

import { StartButton, type StartAction as Start } from "./start-button";
import styles from "./start.module.css";
import { inProgressWords, noneLeftWords, notOnTierWords, START } from "./words";

/**
 * The start page's last piece (stories 6, 70 and 80): the Start button, or why the test cannot
 * start with what to do instead. The server decided which.
 */

type ActionProps = {
  readonly facts: StartFacts;
  readonly confirmed: boolean;
  readonly restartsOn: string;
  /** The Tests page as the Student left it (its Module filter). */
  readonly back?: string;
  readonly start: Start;
};

function Note({
  icon,
  line,
  children,
}: Readonly<{ icon: ReactNode; line: string; children: ReactNode }>): ReactNode {
  return (
    <div className={styles["action"]}>
      <p className={styles["note"]}>
        {icon}
        <span>{line}</span>
      </p>
      {children}
    </div>
  );
}

function Refused({ facts, restartsOn, back = "/tests" }: Readonly<ActionProps>): ReactNode {
  const { decision } = facts;
  if (decision.ok) return null;
  if (decision.reason === "not-on-tier")
    return (
      <Note
        icon={<Lock aria-hidden="true" strokeWidth={2.4} />}
        line={notOnTierWords(facts.kind, decision.comesWith)}
      >
        <Link className={styles["link"]} href="/tiers">
          {START.seeTiers}
        </Link>
      </Note>
    );
  return (
    <Note
      icon={<TriangleAlert aria-hidden="true" strokeWidth={2.4} />}
      line={noneLeftWords(facts.kind, restartsOn)}
    >
      {decision.offerPremium ? (
        <>
          <p className={styles["more"]}>{START.morePremium}</p>
          <Link className={styles["link"]} href="/tiers">
            {START.seeTiers}
          </Link>
        </>
      ) : null}
      <Link className={styles["link"]} href={back}>
        {START.backToTests}
      </Link>
    </Note>
  );
}

export function StartAction(props: Readonly<ActionProps>): ReactNode {
  const { facts } = props;
  if (facts.inProgress !== null)
    return (
      <Note
        icon={<TriangleAlert aria-hidden="true" strokeWidth={2.4} />}
        line={inProgressWords(facts.inProgress.title)}
      >
        <Link className={styles["link"]} href={`/attempts/${facts.inProgress.attemptId}`}>
          {START.goBack}
        </Link>
      </Note>
    );
  if (!props.confirmed)
    return (
      <Note icon={<MailCheck aria-hidden="true" strokeWidth={2.4} />} line={START.confirmEmail}>
        <Link className={styles["link"]} href="/confirm-email">
          {START.enterCode}
        </Link>
      </Note>
    );
  if (!facts.decision.ok) return <Refused {...props} />;
  return (
    <div className={styles["action"]}>
      <StartButton
        testId={facts.testId}
        minutes={facts.minutes}
        kind={facts.kind}
        module={facts.module}
        left={facts.decision.left}
        start={props.start}
      />
    </div>
  );
}
