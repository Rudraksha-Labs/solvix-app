import { Flag } from "lucide-react";
import type { ReactNode } from "react";

import { Stamp } from "@/components/brand/stamp";
import { LockNote } from "@/components/ui/wrapped-piece";
import { bandText } from "@/lib/forms/band-tables";
import { goalShown } from "@/lib/forms/student-settings";
import { stagger } from "@/lib/motion";
import type { GoalShown, Overall } from "@/modules/progress";

import { GoalChange } from "./goal-change";
import styles from "./progress.module.css";
import { daysWords, goalHeading, goalLine, overallNote, PROGRESS } from "./words";

/**
 * The Goal first (story 142): the target band, the exam date and the days left beside the overall
 * estimate now, as stepping stones from band 4 to band 9, "here to there"; the Goal can be changed
 * here, the same Goal as Settings.
 */

const STONES = Array.from({ length: 11 }, (_, index) => 4 + index / 2);

function stoneLook(band: number, now: number | null, target: number | null): string {
  if (now !== null && band <= now) return "done";
  if (target !== null && band <= target) return "gap";
  return "far";
}

function Stones({
  now,
  target,
}: Readonly<{ now: number | null; target: number | null }>): ReactNode {
  const words = `Bands 4 to 9.${now === null ? "" : ` You are at ${bandText(now)}.`}${target === null ? "" : ` Your target is ${bandText(target)}.`}`;
  return (
    <ol className={styles["stones"]} role="img" aria-label={words}>
      {STONES.map((band, index) => (
        <li
          key={band}
          data-look={stoneLook(band, now, target)}
          data-goal={band === target ? "" : undefined}
          {...stagger(index)}
        >
          {band === now ? <span className={styles["pin"]}>You</span> : null}
          {band === target ? (
            <span className={styles["flag"]} data-here={band === now ? "" : undefined}>
              <Flag aria-hidden="true" strokeWidth={2.2} />
            </span>
          ) : null}
          <i className={stoneLook(band, now, target) === "done" ? "coin-in" : undefined} />
          <span className={styles["stoneLabel"]}>
            {band % 1 === 0 || band === now || band === target ? bandText(band) : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}

function OverallStamp({
  overall,
  bands,
}: Readonly<{ overall: Overall | null; bands: boolean }>): ReactNode {
  if (overall !== null)
    return (
      <Stamp value={bandText(overall.band)} label={PROGRESS.overallNow} module="brand" small />
    );
  if (!bands)
    return <Stamp value="?.?" label={PROGRESS.overallLocked} module="brand" look="wrapped" />;
  return null;
}

type GoalProps = {
  readonly goal: GoalShown;
  readonly overall: Overall | null;
  readonly bands: boolean;
  readonly bandComesWith: string | null;
  readonly empty: boolean;
};

function GoalTop({ goal, overall, bands, empty }: Readonly<GoalProps>): ReactNode {
  return (
    <div className={styles["goalTop"]}>
      <div>
        <span className={styles["eyebrow"]}>{PROGRESS.goalEyebrow}</span>
        <h2 id="goal-title">{goalHeading(goal)}</h2>
        {goal.daysLeft === null ? null : (
          <p className={styles["days"]}>{daysWords(goal.daysLeft)}</p>
        )}
      </div>
      {empty ? null : <OverallStamp overall={overall} bands={bands} />}
    </div>
  );
}

function GoalWords(props: Readonly<GoalProps>): ReactNode {
  const { overall, bandComesWith } = props;
  const locked = !props.bands && !props.empty && bandComesWith !== null;
  return (
    <>
      <p className={styles["kindLine"]}>{props.empty ? EMPTY_LINE : goalLine(props)}</p>
      {overall === null ? null : <p className={styles["note"]}>{overallNote(overall)}</p>}
      {locked ? (
        <p>
          <LockNote>Your overall estimate comes with {bandComesWith}</LockNote>
        </p>
      ) : null}
    </>
  );
}

const EMPTY_LINE =
  "Pick the band you need and your exam date. Your first tests will show how far there is to go.";

export function GoalPiece(props: Readonly<GoalProps>): ReactNode {
  const { goal } = props;
  return (
    <section className={`${styles["goal"] ?? ""} enter`} aria-labelledby="goal-title">
      <GoalTop {...props} />
      <Stones now={props.overall?.band ?? null} target={goal.targetBand} />
      <GoalWords {...props} />
      <GoalChange
        goal={goalShown(goal)}
        open={goal.targetBand === null && goal.examDate === null}
      />
    </section>
  );
}
