import { Info } from "lucide-react";
import type { ReactNode } from "react";

import { filtered } from "@/lib/forms/progress";
import type { ProgressReport } from "@/modules/progress";

import { BandsChart } from "../_charts/bands-chart";
import { CriteriaCard, TypesCard } from "../_charts/detail-cards";
import { GhostChart } from "../_charts/ghost-chart";
import { NoneCard } from "../_charts/none-card";
import { ScoresChart } from "../_charts/scores-chart";
import { StandingChart } from "../_charts/standing-chart";
import { WeeksChart } from "../_charts/weeks-chart";
import { ProgressFilters } from "./filters";
import { GoalPiece } from "./goal-piece";
import { FirstTest, LocksCard, NextCard, ScoreTotals, TotalsCard } from "./pieces";
import styles from "./progress.module.css";
import { PROGRESS } from "./words";
import { NONE, noBandsWords, noCriteriaWords, noScoresWords, noTypesWords } from "./none-words";

/**
 * The Progress page (ticket 36; stories 141 to 149; prototype: Progress): the Goal first, where
 * each Module stands, and how the Student got here, in charts the server's filters decide. A
 * Student whose Tier gives no Band Score sees their Express Mock scores and the band charts
 * locked; a new Student sees an inviting empty page. It only shows what the server decided.
 */

function Head({ empty }: Readonly<{ empty: boolean }>): ReactNode {
  return (
    <header className={`${styles["head"] ?? ""} enter`}>
      <h1 id="page-title">{PROGRESS.title}</h1>
      <p>{empty ? PROGRESS.introEmpty : PROGRESS.intro}</p>
    </header>
  );
}

function goalOf(report: ProgressReport): ReactNode {
  return (
    <GoalPiece
      goal={report.goal}
      overall={report.overall}
      bands={report.bands}
      bandComesWith={report.bandComesWith}
      empty={report.empty}
    />
  );
}

function EmptyPage({ report }: Readonly<{ report: ProgressReport }>): ReactNode {
  return (
    <div className={styles["grid"]}>
      {goalOf(report)}
      <FirstTest test={report.firstMock} />
      <GhostChart target={report.goal.targetBand} />
    </div>
  );
}

function ScoresPage({ report }: Readonly<{ report: ProgressReport }>): ReactNode {
  const canClear = filtered(report.filter);
  const only = report.filter.module;
  return (
    <div className={styles["grid"]}>
      {goalOf(report)}
      <ScoreTotals totals={report.totals} tierName={report.tierName} />
      {report.scores.length === 0 ? (
        <NoneCard span title="Express Mock scores" canClear={canClear} text={noScoresWords(only)} />
      ) : (
        <ScoresChart points={report.scores} />
      )}
      {report.bandComesWith === null ? null : <LocksCard comesWith={report.bandComesWith} />}
      <NextCard report={report} canClear={canClear} />
    </div>
  );
}

type Part = { readonly report: ProgressReport; readonly canClear: boolean };

/** Where each Module stands, and bands over time. */
function Bands({ report, canClear }: Readonly<Part>): ReactNode {
  const target = report.goal.targetBand;
  return (
    <>
      {report.standing.length === 0 ? (
        <NoneCard title="Where you stand" canClear={canClear} text={NONE.standing} />
      ) : (
        <StandingChart rows={report.standing} target={target} />
      )}
      {report.points.length === 0 ? (
        <NoneCard
          span
          title="Bands over time"
          canClear={canClear}
          text={noBandsWords(report.filter)}
        />
      ) : (
        <BandsChart points={report.points} target={target} />
      )}
    </>
  );
}

/** Tests each week, Question Types and the Writing Criteria. */
function Details({ report, canClear }: Readonly<Part>): ReactNode {
  return (
    <>
      {report.weeks.length === 0 ? (
        <NoneCard title="Tests done each week" canClear={canClear} text={NONE.weeks} />
      ) : (
        <WeeksChart weeks={report.weeks} kind={report.filter.kind} />
      )}
      {report.types.length === 0 ? (
        <NoneCard
          title="Question Types, weakest first"
          canClear={canClear}
          text={noTypesWords(report.filter)}
        />
      ) : (
        <TypesCard rows={report.types} />
      )}
      {report.criteria === null ? (
        <NoneCard
          title="Writing Criteria"
          canClear={canClear}
          text={noCriteriaWords(report.filter)}
        />
      ) : (
        <CriteriaCard bands={report.criteria} />
      )}
    </>
  );
}

function BandsPage({ report }: Readonly<{ report: ProgressReport }>): ReactNode {
  const canClear = filtered(report.filter);
  return (
    <div className={styles["grid"]}>
      {goalOf(report)}
      <Bands report={report} canClear={canClear} />
      <Details report={report} canClear={canClear} />
      <TotalsCard totals={report.totals} />
      <NextCard report={report} canClear={canClear} />
    </div>
  );
}

export function ProgressView({ report }: Readonly<{ report: ProgressReport }>): ReactNode {
  if (report.empty)
    return (
      <div className={styles["page"]}>
        <Head empty />
        <EmptyPage report={report} />
      </div>
    );
  return (
    <div className={styles["page"]}>
      <Head empty={false} />
      {report.bands ? (
        <p className={styles["estimate"]}>
          <Info aria-hidden="true" strokeWidth={2.4} />
          <span>{PROGRESS.estimate}</span>
        </p>
      ) : null}
      <ProgressFilters filter={report.filter} scoresOnly={!report.bands} />
      {report.bands ? <BandsPage report={report} /> : <ScoresPage report={report} />}
    </div>
  );
}
