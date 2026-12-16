"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { useToast } from "@/components/toast/toast";
import { listeningLengths, type ListeningWork } from "@/lib/test-form";
import type { TestKind } from "@/lib/test-format";

import { chooseKindAction } from "../form-actions";
import { useForm } from "./form-context";
import styles from "./form.module.css";

/**
 * Choosing at the end (decision 204; spec stories 22 to 30): a Listening Test made in the form
 * becomes one Module Mock, or Express Mocks, one Draft for each part, named "Title (Part 1)"… as an
 * import names them. Each choice says how long it lasts. The work is saved first.
 */

const NOT_YET = "Worked out once every part has its times";

function titleOf(work: ListeningWork): string {
  return work.title.trim() === "" ? "Untitled Test" : work.title.trim();
}

export function choiceLines(work: ListeningWork): Readonly<Record<TestKind, string>> {
  const lengths = listeningLengths(work);
  if (lengths === null) return { module: NOT_YET, express: NOT_YET };
  const several = work.parts.length > 1;
  const each = lengths.express.map(
    (minutes, index) =>
      `"${titleOf(work)}${several ? ` (Part ${String(index + 1)})` : ""}", ${String(minutes)} minutes`,
  );
  return {
    module: `Every part in one test: ${String(lengths.module)} minutes, with 30 seconds to check after each part`,
    express: `${each.join("; ")}; each with 30 seconds to check`,
  };
}

const NAMES: Readonly<Record<TestKind, string>> = {
  module: "One Module Mock",
  express: "Express Mocks, one for each part",
};

type Answer =
  | { readonly ok: true; readonly testIds: readonly string[] }
  | { readonly ok: false; readonly problems: readonly string[] };

const FAILED: Answer = { ok: false, problems: ["That did not work this time. Try again."] };

/** Asks the server to make the choice; answers the Tests made or what is missing. */
async function sendChoice(testId: string, kind: TestKind): Promise<Answer> {
  const data = new FormData();
  data.set("testId", testId);
  data.set("kind", kind);
  const sent = await chooseKindAction(null, data);
  const reply = sent?.ok === true ? sent.data : null;
  if (reply === null || "problem" in reply) return FAILED;
  if (reply.ok) return reply;
  return "problems" in reply ? { ok: false, problems: reply.problems } : FAILED;
}

const madeWords = (kind: TestKind, count: number): string =>
  kind === "module" ? "Made one Module Mock." : `Made ${String(count)} Express Mocks.`;

const nextPage = (kind: TestKind, testId: string): string =>
  kind === "module" ? `/admin/tests/${testId}` : "/admin/tests?module=listening";

/** Saves, makes the choice, then goes on; or lists what is missing. */
function useMake(testId: string, flush: () => Promise<unknown>) {
  const [problems, setProblems] = useState<readonly string[]>([]);
  const [pending, start] = useTransition();
  const go = { router: useRouter(), toast: useToast() };
  return {
    make: (kind: TestKind): void => {
      start(async () => {
        const answer = (await flush()) === null ? FAILED : await sendChoice(testId, kind);
        if (!answer.ok) {
          setProblems(answer.problems);
          return;
        }
        go.toast.show(madeWords(kind, answer.testIds.length), "done");
        go.router.push(nextPage(kind, testId));
      });
    },
    problems,
    pending,
  };
}

function Options({
  work,
  kind,
  setKind,
}: Readonly<{ work: ListeningWork; kind: TestKind | null; setKind: (kind: TestKind) => void }>) {
  const lines = choiceLines(work);
  return (
    <fieldset className={styles["step"]}>
      <legend>How will it be used?</legend>
      <div className={styles["pick"]}>
        {(["module", "express"] as const).map((item) => (
          <label key={item}>
            <input
              type="radio"
              name="kind-choice"
              value={item}
              checked={kind === item}
              onChange={() => {
                setKind(item);
              }}
            />
            <span>
              <b>{NAMES[item]}</b>
              <span className={styles["hint"]}>{lines[item]}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Missing({ problems }: Readonly<{ problems: readonly string[] }>): ReactNode {
  if (problems.length === 0) return null;
  return (
    <ul className={styles["problemLine"]} aria-live="polite">
      {problems.map((problem) => (
        <li key={problem}>{problem}</li>
      ))}
    </ul>
  );
}

export function KindChoice({ flush }: Readonly<{ flush: () => Promise<unknown> }>): ReactNode {
  const { work, testId } = useForm();
  const [kind, setKind] = useState<TestKind | null>(null);
  const making = useMake(testId, flush);
  if (work.module !== "listening" || work.kindOpen !== true) return null;
  return (
    <section className={styles["card"]} id="kind-choice" aria-labelledby="kind-choice-head">
      <h2 id="kind-choice-head">Last step</h2>
      <Options work={work} kind={kind} setKind={setKind} />
      <Missing problems={making.problems} />
      <div className={styles["addAnswer"]}>
        <Button
          variant="ink"
          disabled={kind === null || making.pending}
          onClick={() => {
            if (kind !== null) making.make(kind);
          }}
        >
          {kind === "express" ? "Make them" : "Make it"}
          <ArrowRight aria-hidden="true" />
        </Button>
      </div>
    </section>
  );
}
