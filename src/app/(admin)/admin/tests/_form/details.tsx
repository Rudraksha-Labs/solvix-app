"use client";

import type { ReactNode } from "react";

import { changeTop, EXPRESS_MINUTES_MAX, MODULE_RULES, workCount } from "@/lib/test-form";
import type { TestState } from "@/modules/question-bank";

import { StatePill } from "../_parts/state-pill";
import { KIND_WORDS, MODULE_WORDS } from "../_parts/words";
import { NumberInput, TextInput } from "./bits";
import { useForm } from "./form-context";
import { STATE_LINE } from "./form-words";
import styles from "./form.module.css";

/**
 * The Test's details (stories 215 and 216): its title, its Module and Test Kind (locked once
 * chosen), its length, for Listening the time to check answers, its state, and the rule it
 * follows with the count now.
 */

const PLACEHOLDER = {
  reading: "Such as Academic Reading 2",
  listening: "Such as Academic Listening 2",
  writing: "Such as Academic Writing 2",
} as const;

function lengthHint(module: keyof typeof MODULE_RULES, kind: "express" | "module"): string {
  if (kind === "express")
    return `An Express Mock is short: up to ${String(EXPRESS_MINUTES_MAX)} minutes. The timer cannot be paused.`;
  const minutes = `The real exam gives ${String(MODULE_RULES[module].minutes)} minutes.`;
  return module === "listening"
    ? `${minutes} That counts the recording and the checking time.`
    : minutes;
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

function CheckTime(): ReactNode {
  const { work, edit } = useForm();
  if (work.module !== "listening") return null;
  return (
    <NumberInput
      label="Time to check answers after the recording, in minutes"
      hint="Then the test submits itself. The real exam gives 2 minutes."
      step={0.5}
      value={work.checkMinutes}
      onNumber={(checkMinutes) => {
        edit((now) => changeTop(now, { checkMinutes }));
      }}
    />
  );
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

function KindAndLength(): ReactNode {
  const { work, edit } = useForm();
  return (
    <div className={styles["fields"]} data-two="true">
      <div className={styles["rule"]}>
        <div>
          <span className={styles["label"]}>Module and Test Kind</span>
          <span>
            {MODULE_WORDS[work.module]} · {KIND_WORDS[work.kind]}
          </span>
          <span className={styles["hint"]}>Fixed once the Test is started.</span>
        </div>
      </div>
      <NumberInput
        label="Length in minutes"
        hint={lengthHint(work.module, work.kind)}
        value={work.minutes}
        onNumber={(minutes) => {
          edit((now) => changeTop(now, { minutes }));
        }}
      />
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
      <CheckTime />
      <StateAndRule state={state} />
    </section>
  );
}
