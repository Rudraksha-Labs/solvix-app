"use client";

import { CircleSlash, Sparkles } from "lucide-react";
import type { ReactNode } from "react";

import { endTrialForm, startTrialForm } from "@/lib/forms/students";
import { dateWords } from "@/lib/time";

import table from "../../consultancies/_parts/consultancies.module.css";
import { endTrialAction, startTrialAction } from "../[id]/actions";
import { Opener, ReasonDialog, type Student } from "./reason-dialog";
import { trialEndedSaid, trialStartedSaid } from "./student-words";

/**
 * Ending a Student's Trial early, or starting one by hand (story 187; prototype: One Student),
 * each after a dialog with a reason; the Trial's Tier and days come from Settings.
 */

type EndProps = { readonly student: Student; readonly tierName: string; readonly freeTier: string };

function EndBody({ student, tierName, freeTier }: EndProps): ReactNode {
  return (
    <>
      <p>
        {student.name} goes back to {freeTier} at once and loses {tierName}. They stay linked to
        their Consultancy and their Results are kept.
      </p>
      <p>A Student gets the Trial once, so it cannot be started again.</p>
    </>
  );
}

export function EndTrialButton(props: EndProps): ReactNode {
  const { student } = props;
  return (
    <Opener
      variant="danger"
      icon={<CircleSlash aria-hidden="true" strokeWidth={2.4} />}
      label="End the Trial early"
      dialog={(close) => (
        <ReasonDialog
          id="end-trial"
          title={`End ${student.name}'s Trial today?`}
          body={<EndBody {...props} />}
          label="End the Trial today"
          danger
          student={student}
          schema={endTrialForm.schema}
          action={endTrialAction}
          wordsOf={(answer) => trialEndedSaid(student.name, answer)}
          onClose={close}
        />
      )}
    />
  );
}

type StartProps = {
  readonly student: Student;
  readonly terms: { readonly tierName: string; readonly days: number; readonly endsAt: Date };
  readonly freeTier: string;
};

function StartBody({ student, terms, freeTier }: StartProps): ReactNode {
  const days = terms.days === 1 ? "1 day" : `${String(terms.days)} days`;
  return (
    <>
      <p>
        Gives {student.name} {terms.tierName} for {days}, from today until{" "}
        <b>{dateWords(terms.endsAt)}</b>. A Student gets the Trial once.
      </p>
      <p className={table["hint"]}>
        When it ends they are on {freeTier}. The Tier and the days come from Settings.
      </p>
    </>
  );
}

export function StartTrialButton(props: StartProps): ReactNode {
  const { student } = props;
  return (
    <Opener
      variant="ink"
      icon={<Sparkles aria-hidden="true" strokeWidth={2.4} />}
      label="Start a Trial"
      dialog={(close) => (
        <ReasonDialog
          id="start-trial"
          title={`Start a Trial for ${student.name}?`}
          body={<StartBody {...props} />}
          label="Start the Trial"
          student={student}
          schema={startTrialForm.schema}
          action={startTrialAction}
          wordsOf={(answer) => trialStartedSaid(student.name, answer)}
          onClose={close}
        />
      )}
    />
  );
}
