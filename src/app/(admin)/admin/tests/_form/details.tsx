"use client";

import type { ReactNode } from "react";

import { LISTENING_CHECK_MINUTES } from "@/lib/test-format";
import {
  changeTop,
  EXPRESS_MINUTES_MAX,
  listeningLengths,
  listeningWorkMinutes,
  MODULE_RULES,
  type ListeningWork,
  workCount,
} from "@/lib/test-form";
import type { TestState } from "@/modules/question-bank";

import { StatePill } from "../_parts/state-pill";
import { KIND_WORDS, MODULE_WORDS } from "../_parts/words";
import { NumberInput, TextInput } from "./bits";
import { useForm } from "./form-context";
import { kindWords, STATE_LINE } from "./form-words";
import styles from "./form.module.css";

/**
 * The Test's details (stories 215 and 216): its title, its Module and Test Kind (locked once
 * chosen), its length (for Listening, worked out from its parts' times), its state, and the rule
 * it follows with the count now.
 */

const PLACEHOLDER = {
  reading: "Such as Academic Reading 2",
  listening: "Such as Academic Listening 2",
  writing: "Such as Academic Writing 2",
} as const;

function lengthHint(module: keyof typeof MODULE_RULES, kind: "express" | "module"): string {
  if (kind === "express")
    return `An Express Mock is short: up to ${String(EXPRESS_MINUTES_MAX)} minutes. The timer cannot be paused.`;
  return `The real exam gives ${String(MODULE_RULES[module].minutes)} minutes.`;
}

function ruleWords(
  module: keyof typeof MODULE_RULES,
  kind: "express" | "module",
): readonly [string, string] {
  if (kind === "module")
    return [`The rule for a ${MODULE_WORDS[module]} Module Mock`, `${MODULE_RULES[module].words}.`];
  return [
    "The rule for an Express Mock",
    module === "writing" ? "One short task." : "Short, with any number of questions.",
  ];
}

function StateAndRule({ state }: Readonly<{ state: TestState }>): ReactNode {
  const { work } = useForm();
  const [ruleHead, ruleLine] = ruleWords(work.module, work.kind);
  return (
    <div className={styles["rule"]}>
      <div>
        <span className={styles["label"]}>State</span>
        <StatePill state={state} />
        <span className={styles["hint"]}>{STATE_LINE[state]}</span>
      </div>
      <div>
        <span className={styles["label"]}>{ruleHead}</span>
        <span>
          {ruleLine} <b>Now: {workCount(work).words}.</b>
        </span>
      </div>
    </div>
  );
}

/** While the Test Kind is open, the length of each choice (decision 204). */
function OpenLength({ work }: Readonly<{ work: ListeningWork }>): ReactNode {
  const lengths = listeningLengths(work);
  return (
    <div className={styles["rule"]}>
      <div>
        <span className={styles["label"]}>Length</span>
        <span>
          {lengths === null
            ? "Worked out once every part has its times."
            : `As one Module Mock: ${String(lengths.module)} minutes. As Express Mocks: ${lengths.express.map(String).join(", ")} minutes.`}
        </span>
        <span className={styles["hint"]}>
          The parts&apos; times, then 2 minutes to check a Module Mock, 1 minute each Express Mock.
        </span>
      </div>
    </div>
  );
}

/**
 * A Listening Test's length is worked out, never typed (decision 204): its parts' times, then
 * the checking time its Test Kind gives.
 */
function ListeningLength(): ReactNode {
  const { work } = useForm();
  if (work.module !== "listening") return null;
  if (work.kindOpen === true) return <OpenLength work={work} />;
  const check = LISTENING_CHECK_MINUTES[work.kind];
  const minutes = listeningWorkMinutes(work);
  return (
    <div className={styles["rule"]}>
      <div>
        <span className={styles["label"]}>Length</span>
        <span>
          {minutes === null
            ? "Worked out once every part has its times."
            : `${String(minutes)} minutes`}
        </span>
        <span className={styles["hint"]}>
          {`The parts' times, then ${String(check)} minute${check === 1 ? "" : "s"} to check answers.`}
        </span>
      </div>
    </div>
  );
}

function KindAndLength(): ReactNode {
  const { work, edit } = useForm();
  return (
    <div className={styles["fields"]} data-two="true">
      <div className={styles["rule"]}>
        <div>
          <span className={styles["label"]}>Module and Test Kind</span>
          <span>
            {MODULE_WORDS[work.module]} · {kindWords(work, KIND_WORDS)}
          </span>
          <span className={styles["hint"]}>
            {work.module === "listening" && work.kindOpen === true
              ? "Chosen in the last step, below the parts."
              : "Fixed once the Test is started."}
          </span>
        </div>
      </div>
      {work.module === "listening" ? (
        <ListeningLength />
      ) : (
        <NumberInput
          label="Length in minutes"
          hint={lengthHint(work.module, work.kind)}
          value={work.minutes}
          onNumber={(minutes) => {
            edit((now) => changeTop(now, { minutes }));
          }}
        />
      )}
    </div>
  );
}

export function Details({ state }: Readonly<{ state: TestState }>): ReactNode {
  const { work, edit } = useForm();
  return (
    <section className={styles["card"]} id="details" tabIndex={-1} aria-labelledby="details-head">
      <h2 id="details-head">Details</h2>
      <TextInput
        label="Title"
        maxLength={200}
        placeholder={PLACEHOLDER[work.module]}
        value={work.title}
        onText={(title) => {
          edit((now) => changeTop(now, { title }));
        }}
      />
      <KindAndLength />
      <StateAndRule state={state} />
    </section>
  );
}
