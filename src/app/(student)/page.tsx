import { MailCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { CreditLine } from "@/components/ui/credit-line";

import { currentUser } from "../_server/accounts";
import { AllowancePanel } from "./_components/allowance-panel";
import { RunningTest } from "./_components/running-test";
import { Greeting } from "./_home/greeting";
import { homeData, type HomeData } from "./_home/home-data";
import { LaterShelf } from "./_home/later-shelf";
import { ModuleTiles } from "./_home/module-tiles";
import { PointerLight } from "./_home/pointer-light";
import { TierAdds } from "./_home/tier-adds";
import { FirstMock, PickCard } from "./_home/today";
import { trialEndSeen } from "./_trial/actions";
import type { HomeTrial } from "./_trial/home-trial";
import { LinkLine } from "./_trial/link-line";
import { TrialCard } from "./_trial/trial-card";
import { TrialEnded } from "./_trial/trial-ended";
import styles from "./_home/home.module.css";

/** The line saying the Trial ended (shown once), and the quiet line while a link waits. */
function TrialLines({ trial }: Readonly<{ trial: HomeTrial }>): ReactNode {
  return (
    <>
      {trial.ended === null ? null : <TrialEnded line={trial.ended} seen={trialEndSeen} />}
      {trial.waitingFor === null ? null : <LinkLine consultancy={trial.waitingFor} />}
    </>
  );
}

function ConfirmLine(): ReactNode {
  return (
    <p className={styles["confirm"]}>
      <MailCheck aria-hidden="true" strokeWidth={2.4} />
      <span>
        <span>Confirm your email before your first test.</span>
        <Link href="/confirm-email">Enter the code</Link>
      </span>
    </p>
  );
}

/** The Trial, the test left running and the first mock, in that order, when there are some. */
function firstPieces({ data, now }: Readonly<{ data: HomeData; now: Date }>): ReactNode[] {
  const { trial, running, board } = data;
  return [
    trial.running === null ? null : (
      <TrialCard key="trial" trial={trial.running.trial} consultancy={trial.running.consultancy} />
    ),
    running === null ? null : <RunningTest key="run" running={running} now={now} big />,
    board.firstMock === null ? null : <FirstMock key="first" test={board.firstMock.test} />,
  ].filter((piece) => piece !== null);
}

/** The pieces for today, side by side on a computer: the Trial, the test left running, then
 *  the first mock or today's pick (prototype: Home `.hrow.today`). */
function Today({ data, now }: Readonly<{ data: HomeData; now: Date }>): ReactNode {
  const pieces = firstPieces({ data, now });
  const { pick } = data.board;
  const shown =
    pick === null
      ? pieces
      : [...pieces, <PickCard key="pick" pick={pick} paired={pieces.length > 0} index={1} />];
  if (shown.length === 0) return null;
  return (
    <div className={styles["today"]} data-n={shown.length}>
      {shown}
    </div>
  );
}

/**
 * Home (ticket 33; stories 32 to 41, 275, 276 and 279; prototype: Home): the greeting with the
 * Tier and the target band, the once-only banners and the waiting link's line, the pieces for
 * today, the Module tiles, the Monthly Allowance with what Plus and Max add for a Basic Student,
 * the "Coming soon" shelf, and the credit line last. Everything is decided on the server.
 */
export default async function HomePage(): Promise<ReactNode> {
  const user = await currentUser();
  if (user === null) return null;
  const now = new Date();
  const data = await homeData(user, now);
  return (
    <>
      <PointerLight />
      <div className={styles["home"]}>
        <Greeting shown={data.greeting}>
          {/* Ticket 38: the once-only banner of a decided Premium Request goes here, first. */}
          <TrialLines trial={data.trial} />
        </Greeting>
        {user.confirmed ? null : <ConfirmLine />}
        <div className={styles["board"]}>
          <Today data={data} now={now} />
          <ModuleTiles tiles={data.board.tiles} first={2} />
          <div className={styles["plan"]}>
            <AllowancePanel allowance={data.allowance} />
            {data.board.adds === null ? null : <TierAdds adds={data.board.adds} index={6} />}
          </div>
          <LaterShelf />
        </div>
      </div>
      <CreditLine year={now.getFullYear()} />
    </>
  );
}
