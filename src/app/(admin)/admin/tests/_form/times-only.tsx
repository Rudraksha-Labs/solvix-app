"use client";

import { useState, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import type { PartTimes } from "@/modules/question-bank";

import { changeTimesAction } from "../form-actions";
import { TextInput } from "./bits";
import styles from "./form.module.css";

/**
 * Each part's times of a Listening Test the form cannot hold (spec story 29; decision 204): an
 * imported Draft's times are fixed here without importing it again. All are sent together and
 * checked as the format checks them; a refusal lists why and keeps the old times.
 */

const TIME_HINT = "In the whole recording, like 6:30 or 1:02:05.";

type Said =
  { readonly kind: "saved" } | { readonly kind: "refused"; readonly why: readonly string[] };

const NOT_SENT = ["Not saved. Check the connection and try again."];

async function send(testId: string, times: readonly PartTimes[]): Promise<Said> {
  const data = new FormData();
  data.set("testId", testId);
  data.set("times", JSON.stringify(times));
  try {
    const answer = await changeTimesAction(null, data);
    if (answer?.ok !== true || !("ok" in answer.data)) return { kind: "refused", why: NOT_SENT };
    if (answer.data.ok) return { kind: "saved" };
    const why = "problems" in answer.data ? answer.data.problems : ["This Test was not found."];
    return { kind: "refused", why };
  } catch {
    return { kind: "refused", why: NOT_SENT };
  }
}

function PartRow({
  index,
  part,
  onChange,
}: Readonly<{ index: number; part: PartTimes; onChange: (part: PartTimes) => void }>) {
  const name = `Part ${String(index + 1)}`;
  return (
    <fieldset className={styles["fields"]} data-two="true">
      <legend className={styles["label"]}>{name}</legend>
      <TextInput
        label={`${name} starts at`}
        hint={TIME_HINT}
        maxLength={8}
        value={part.from}
        onText={(from) => {
          onChange({ ...part, from });
        }}
      />
      <TextInput
        label={`${name} ends at`}
        hint={TIME_HINT}
        maxLength={8}
        value={part.to}
        onText={(to) => {
          onChange({ ...part, to });
        }}
      />
    </fieldset>
  );
}

function SaidLine({ said }: Readonly<{ said: Said | null }>): ReactNode {
  if (said === null) return null;
  if (said.kind === "saved") return <p role="status">Saved.</p>;
  return (
    <div role="alert">
      <p>Not saved:</p>
      <ul>
        {said.why.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

export function TimesOnly({
  testId,
  first,
}: Readonly<{ testId: string; first: readonly PartTimes[] }>): ReactNode {
  const [times, setTimes] = useState<readonly PartTimes[]>(first);
  const [sending, setSending] = useState<{ said: Said | null; busy: boolean }>({
    said: null,
    busy: false,
  });
  return (
    <section className={styles["card"]} aria-labelledby="times-only">
      <h2 id="times-only">Each part&apos;s times</h2>
      {times.map((part, index) => (
        <PartRow
          key={index}
          index={index}
          part={part}
          onChange={(changed) => {
            setTimes((now) => now.map((one, at) => (at === index ? changed : one)));
          }}
        />
      ))}
      <Button
        disabled={sending.busy}
        onClick={() => {
          setSending((now) => ({ ...now, busy: true }));
          void send(testId, times).then((said) => {
            setSending({ said, busy: false });
          });
        }}
      >
        Save the times
      </Button>
      <SaidLine said={sending.said} />
    </section>
  );
}
