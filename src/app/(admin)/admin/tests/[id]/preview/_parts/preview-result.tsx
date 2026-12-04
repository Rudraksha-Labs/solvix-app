"use client";

import { Eye, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";

import { ResultView } from "@/app/(student)/results/[attemptId]/_parts/result-view";
import { WritingResultView } from "@/app/(student)/results/[attemptId]/_parts/writing-result";
import { Button, ButtonLink } from "@/components/form/button";

import bank from "../../../_parts/bank.module.css";
import styles from "./preview.module.css";
import type { PreviewAnswer } from "./stand-ins";
import { formAddress, PREVIEW } from "./words";

/**
 * What comes after Submit in a preview (story 225): the Result as a Student on the highest Tier
 * sees it, led by a note that nothing was kept and the ways on: back to the form, or the Test
 * again. When the answers could not be marked it says so, with the same ways on.
 */

type Props = {
  readonly testId: string;
  readonly answer: PreviewAnswer | null;
  /** The highest Tier's name, from the Settings. */
  readonly tierName: string;
  readonly onAgain: () => void;
};

function Ways({ testId, onAgain }: Pick<Props, "testId" | "onAgain">): ReactNode {
  return (
    <div className={styles["acts"]}>
      <ButtonLink variant="ghost" href={formAddress(testId)}>
        {PREVIEW.toForm}
      </ButtonLink>
      <Button variant="ink" onClick={onAgain}>
        <RotateCcw aria-hidden="true" strokeWidth={2.2} />
        {PREVIEW.again}
      </Button>
    </div>
  );
}

function Note({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  return (
    <p className={bank["note"]} role="status">
      <Eye aria-hidden="true" strokeWidth={2.2} />
      <span>{children}</span>
    </p>
  );
}

export function PreviewResult({ testId, answer, tierName, onAgain }: Props): ReactNode {
  const top = (
    <div className={styles["top"]}>
      <Note>{PREVIEW.resultNote(tierName)}</Note>
      <Ways testId={testId} onAgain={onAgain} />
    </div>
  );
  if (answer === null || "problem" in answer || !answer.ok)
    return (
      <div className={bank["page"]}>
        <Note>{answer === null ? PREVIEW.failed : PREVIEW.gone}</Note>
        <Ways testId={testId} onAgain={onAgain} />
      </div>
    );
  const { result } = answer;
  if (result.module === "writing") return <WritingResultView result={result} top={top} />;
  const comesWith = { band: null, explanations: null };
  return <ResultView shown={{ result, target: null, comesWith }} top={top} />;
}
