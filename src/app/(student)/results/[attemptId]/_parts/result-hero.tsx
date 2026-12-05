"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import { useRef, type ReactNode } from "react";

import { ModuleChip } from "@/components/brand/module-chip";
import { ModuleGlyph } from "@/components/brand/module-glyph";
import { Stamp } from "@/components/brand/stamp";
import { Confetti } from "@/components/reveal/confetti";
import { CountUp } from "@/components/reveal/count-up";
import { ButtonLink } from "@/components/form/button";
import { TIERS_PAGE } from "@/components/ui/tier-badge";
import { LockNote } from "@/components/ui/wrapped-piece";
import { bandText } from "@/lib/forms/band-tables";

import { KIND_NAMES, MODULE_NAMES } from "../../../tests/_words/test-words";
import {
  celebration,
  expressLine,
  lockedBandLine,
  moduleLine,
  RESULT,
  scoreWords,
  timeWords,
} from "../words";
import styles from "./result.module.css";
import type { ResultShown } from "./shown";

/** Pips (10.11) only for a short test; an Express Mock has about five questions. */
const MOST_PIPS = 10;
/** Confetti after the stamp lands, or after the score has counted. */
const BURST_AFTER = { stamp: 720, score: 1000 } as const;

function Stat({ value, label }: Readonly<{ value: ReactNode; label: string }>): ReactNode {
  return (
    <div className={styles["stat"]}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

function Pips({ result }: Readonly<{ result: ResultShown["result"] }>): ReactNode {
  if (result.questions.length > MOST_PIPS) return null;
  return (
    <ol className={styles["pips"]} aria-label="Each question, right or wrong">
      {result.questions.map((question, index) => {
        const Mark = question.right ? Check : X;
        const word = question.right ? RESULT.right : RESULT.wrong;
        return (
          <li
            key={question.number}
            className="pip-in"
            data-right={question.right}
            style={{ "--i": String(index) }}
          >
            <Mark aria-hidden="true" strokeWidth={3.4} />
            <span
              className={styles["hidden"]}
            >{`Question ${String(question.number)}: ${word}`}</span>
          </li>
        );
      })}
    </ol>
  );
}

function ExpressScore({ result }: Readonly<{ result: ResultShown["result"] }>): ReactNode {
  const { score } = result;
  return (
    <>
      <p className={styles["bigscore"]} aria-label={`${scoreWords(score)} correct`}>
        <CountUp value={score.right} delay={250} />
        <small aria-hidden="true">of</small>
        <span aria-hidden="true">{score.total}</span>
      </p>
      <Pips result={result} />
      <p className={styles["kindLine"]}>{expressLine(score)}</p>
    </>
  );
}

function ModuleBand({ shown, band }: Readonly<{ shown: ResultShown; band: number }>): ReactNode {
  const { result } = shown;
  return (
    <>
      <span className={styles["landing"]} aria-label={`${RESULT.bandLabel} ${bandText(band)}`}>
        <span className={`${styles["ring"] ?? ""} ring-out`} aria-hidden="true" />
        <Stamp
          look="hero"
          module={result.module}
          label={RESULT.bandLabel}
          value={<CountUp value={band} step={0.5} decimals={1} delay={350} />}
        />
      </span>
      <p className={styles["estimate"]}>{RESULT.estimate}</p>
      <p className={styles["kindLine"]}>{moduleLine(band, shown.target, result.module)}</p>
    </>
  );
}

function LockedBand({ shown, tier }: Readonly<{ shown: ResultShown; tier: string }>): ReactNode {
  return (
    <>
      <Stamp look="wrapped" module={shown.result.module} label={RESULT.bandLabel} value="?.?" />
      <LockNote>{`Your estimated Band Score comes with ${tier}`}</LockNote>
      <p className={styles["kindLine"]}>{lockedBandLine(shown.result.score, tier)}</p>
    </>
  );
}

/** The score or Band Score at the hero's centre, by the Result's kind and what it includes. */
function Score({ shown }: Readonly<{ shown: ResultShown }>): ReactNode {
  const { result, comesWith } = shown;
  if (result.kind === "express") return <ExpressScore result={result} />;
  if (result.band !== null) return <ModuleBand shown={shown} band={result.band} />;
  if (result.locked.band && comesWith.band !== null)
    return <LockedBand shown={shown} tier={comesWith.band} />;
  return <p className={styles["kindLine"]}>{`${scoreWords(result.score)} right.`}</p>;
}

function Stats({ shown }: Readonly<{ shown: ResultShown }>): ReactNode {
  const { result, target } = shown;
  const time = <Stat value={timeWords(result.secondsTaken)} label={RESULT.timeTaken} />;
  if (result.kind === "express")
    return (
      <div className={styles["stats"]}>
        {time}
        <Stat
          value={`${String(result.score.right)} correct`}
          label={`of ${String(result.score.total)} questions`}
        />
      </div>
    );
  return (
    <div className={styles["stats"]}>
      <Stat value={scoreWords(result.score)} label={RESULT.score} />
      {time}
      {result.band !== null && target !== null ? (
        <Stat value={bandText(target)} label={RESULT.target} />
      ) : null}
    </div>
  );
}

/** Under the stats: an Express Mock's quiet line, or the way to the Tiers for a locked band. */
function After({ shown, preview }: Readonly<HeroProps>): ReactNode {
  const { result, comesWith } = shown;
  if (result.kind === "express")
    return (
      <p className={styles["note"]}>
        {RESULT.expressNote}
        {preview === true ? null : (
          <>
            {" "}
            <Link href="/tests">{RESULT.openTests}</Link>
          </>
        )}
      </p>
    );
  if (!result.locked.band || comesWith.band === null || preview === true) return null;
  return <ButtonLink href={TIERS_PAGE}>{RESULT.seeTiers}</ButtonLink>;
}

/**
 * A Result's hero (prototype: Result: Express Mock, Result: Reading Module Mock): the Module and
 * kind, the title, then the score (an Express Mock, never a Band Score) or the estimated Band
 * Score landing like a stamp, labelled an estimate. A celebration proportionate to the result:
 * the numbers count up, the pips pop in, confetti flies; all of it off with less motion, and the
 * page complete without it (11.7).
 */
type HeroProps = {
  readonly shown: ResultShown;
  /** An Admin's preview (ticket 29) or view of a Student's Result (ticket 40): no ways on. */
  readonly preview?: boolean | undefined;
};

export function ResultHero({ shown, preview }: Readonly<HeroProps>): ReactNode {
  const burst = useRef<HTMLDivElement | null>(null);
  const { result } = shown;
  const landed = result.kind === "module" && result.band !== null;
  return (
    <section className={styles["hero"]} aria-labelledby="result-title">
      <span className={styles["shape"]} aria-hidden="true">
        <ModuleGlyph module={result.module} />
      </span>
      <span className={styles["shape"]} data-second="true" aria-hidden="true">
        <ModuleGlyph module={result.module} />
      </span>
      <p className={styles["who"]}>
        <ModuleChip module={result.module} />
        <span>{`${MODULE_NAMES[result.module]} · ${KIND_NAMES[result.kind]}`}</span>
      </p>
      <h1 id="result-title">{result.title}</h1>
      {result.submittedBy === "clock" ? <p className={styles["clock"]}>{RESULT.clock}</p> : null}
      <div ref={burst} className={styles["centre"]}>
        <Score shown={shown} />
      </div>
      <Stats shown={shown} />
      <After shown={shown} preview={preview} />
      {result.locked.band ? null : (
        <Confetti
          from={burst}
          size={celebration(result.score, result.band, shown.target)}
          delay={landed ? BURST_AFTER.stamp : BURST_AFTER.score}
        />
      )}
    </section>
  );
}
