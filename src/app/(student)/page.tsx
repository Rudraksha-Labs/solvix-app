import { MailCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { CreditLine } from "@/components/ui/credit-line";
import { getDatabase } from "@/lib/db";
import { dayMonthWords } from "@/lib/time";
import { attemptInProgress } from "@/modules/attempts";
import { monthlyAllowance } from "@/modules/entitlements";

import { currentUser } from "../_server/accounts";
import { trialEndSeen } from "./_trial/actions";
import { homeTrial, type HomeTrial } from "./_trial/home-trial";
import { LinkLine } from "./_trial/link-line";
import { TrialCard } from "./_trial/trial-card";
import { TrialEnded } from "./_trial/trial-ended";
import { AllowancePanel, type AllowanceShown } from "./_components/allowance-panel";
import { RunningTest } from "./_components/running-test";
import styles from "./home.module.css";

/** The first word of the name, as Home greets the Student ("Welcome, Sita"). */
function firstName(name: string): string {
  return name.split(/\s+/)[0] ?? name;
}

/** What is left this month, decided by Entitlements on the server (stories 34 and 57). */
async function allowanceFor(studentId: string): Promise<AllowanceShown> {
  const allowance = await monthlyAllowance(getDatabase(), studentId);
  return { restartsOn: dayMonthWords(allowance.restartsAt), kinds: allowance.kinds };
}

/** The quiet line while a link waits, or the line saying the Trial ended (shown once). */
function TrialLines({ trial }: Readonly<{ trial: HomeTrial }>): ReactNode {
  return (
    <>
      {trial.ended === null ? null : <TrialEnded line={trial.ended} seen={trialEndSeen} />}
      {trial.waitingFor === null ? null : <LinkLine consultancy={trial.waitingFor} />}
    </>
  );
}

/**
 * Home, for now (ticket 06): greets the Student by name and asks an unconfirmed Student to confirm
 * before their first test (story 6), then shows the Monthly Allowance (ticket 14, story 34). It
 * ends with the credit line (story 275). Home itself is built in ticket 33; Log out is in the
 * profile menu (ticket 09). Ticket 15: the line while a Consultancy Link waits, the Trial while
 * it runs, and the line saying it ended, once. Ticket 19: a test left running, with the way back.
 */
export default async function HomePage(): Promise<ReactNode> {
  const user = await currentUser();
  if (user === null) return null;
  const now = new Date();
  const [allowance, trial, running] = await Promise.all([
    allowanceFor(user.id),
    homeTrial(user.id, now),
    attemptInProgress(getDatabase(), user.id, now),
  ]);
  return (
    <>
      <div className={styles["home"]}>
        <div className={styles["hello"]}>
          <h1>Welcome, {firstName(user.name)}</h1>
          <p>Your board is empty for now. One short test will fill it.</p>
          <TrialLines trial={trial} />
        </div>
        {user.confirmed ? null : (
          <p className={styles["confirm"]}>
            <MailCheck aria-hidden="true" strokeWidth={2.4} />
            <span>
              <span>Confirm your email before your first test.</span>
              <Link href="/confirm-email">Enter the code</Link>
            </span>
          </p>
        )}
        {running === null ? null : <RunningTest running={running} now={now} />}
        {trial.running === null ? null : (
          <TrialCard trial={trial.running.trial} consultancy={trial.running.consultancy} />
        )}
        <AllowancePanel allowance={allowance} />
      </div>
      <CreditLine year={new Date().getFullYear()} />
    </>
  );
}
