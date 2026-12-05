import { Lock, MailCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import type { StartFacts } from "@/modules/attempts";
import type { TestHistory } from "@/modules/results";

import { StartButton, type StartAction as Start } from "./start-button";
import styles from "./start.module.css";
import { inProgressWords, noneLeftWords, notOnTierWords, START, takenWords } from "./words";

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
  /** How often the Student took this Test and the last score (ticket 35); null when never. */
  readonly taken?: TestHistory | null;
};

/** "You have taken this 2 times. Last score 3 of 5. Take it again …" (ticket 35; story 70). */
function TakenBefore({ taken }: Readonly<{ taken: TestHistory }>): ReactNode {
  const words = takenWords(taken);
  return (
    <p className={styles["retake"]}>
      <b>{words.times}</b> {words.last === null ? null : <>{words.last} </>}
      {START.againMore}
    </p>
  );
}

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
  const taken = props.taken ?? null;
  return (
    <div className={styles["action"]}>
      {taken === null ? null : <TakenBefore taken={taken} />}
      <StartButton
        again={taken !== null}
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
