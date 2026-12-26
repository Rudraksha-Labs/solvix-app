"use client";

import { ArrowRight, Upload } from "lucide-react";
import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";

import { ModuleMark } from "@/components/brand/module-mark";
import { Button } from "@/components/form/button";
import { MODULE_RULES, type FormKind, type FormModule } from "@/lib/test-form";

import { MODULE_WORDS } from "../_parts/words";
import { createTestAction } from "../form-actions";
import styles from "./form.module.css";

/**
 * Starting a Test by hand (story 215; prototype: Admin, Add a Test): two large choices, the
 * Module (Speaking comes later) and the Test Kind with its rule, then "Open the form". The Test
 * starts as a Draft; its Module and Test Kind are fixed from then on. Listening asks no Test Kind
 * here: it is chosen at the end of the form, one Module Mock or Express Mocks (decision 204).
 */

const MODULES: readonly { readonly id: FormModule | "speaking"; readonly line: string }[] = [
  { id: "reading", line: "Passages with question groups" },
  { id: "listening", line: "Recordings with question groups" },
  { id: "writing", line: "Tasks with a Model Answer" },
  { id: "speaking", line: "Coming soon" },
];

function ModuleStep({
  module,
  setModule,
}: Readonly<{ module: FormModule | null; setModule: (module: FormModule) => void }>): ReactNode {
  return (
    <fieldset className={styles["step"]}>
      <legend>
        <span className={styles["number"]}>1</span>Which Module?
      </legend>
      <div className={styles["pick"]}>
        {MODULES.map((item) => (
          <label key={item.id}>
            <input
              type="radio"
              name="module"
              value={item.id}
              disabled={item.id === "speaking"}
              checked={module === item.id}
              onChange={() => {
                if (item.id !== "speaking") setModule(item.id);
              }}
            />
            <ModuleMark module={item.id} size="large" />
            <span>
              <b>{MODULE_WORDS[item.id]}</b>
              <span className={styles["hint"]}>{item.line}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function kindLine(kind: FormKind, module: FormModule | null): string {
  if (kind === "express") return "A short test: up to 15 minutes, any number of questions.";
  if (module === null) return "The real exam's shape. Choose a Module to see its rule.";
  return `The real exam's shape: ${MODULE_RULES[module].words}.`;
}

function KindStep({
  module,
  kind,
  setKind,
}: Readonly<{
  module: FormModule | null;
  kind: FormKind | null;
  setKind: (kind: FormKind) => void;
}>): ReactNode {
  return (
    <fieldset className={styles["step"]}>
      <legend>
        <span className={styles["number"]}>2</span>Which Test Kind?
      </legend>
      <div className={styles["pick"]}>
        {(["express", "module"] as const).map((item) => (
          <label key={item}>
            <input
              type="radio"
              name="kind"
              value={item}
              checked={kind === item}
              onChange={() => {
                setKind(item);
              }}
            />
            <span>
              <b>{item === "express" ? "Express Mock" : "Module Mock"}</b>
              <span className={styles["hint"]}>{kindLine(item, module)}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type Chosen = { readonly module: FormModule | null; readonly kind: FormKind | null };

/** Whether the form can open: a Module, and a Test Kind unless the Module is Listening. */
export const canOpen = ({ module, kind }: Chosen): boolean =>
  module === "listening" || (module !== null && kind !== null);

export function chosenWords({ module, kind }: Chosen): string {
  if (module === "listening")
    return "You are adding a Listening Test. It starts as a Draft. At the end you choose one Module Mock, or Express Mocks, one for each part.";
  if (module !== null && kind !== null)
    return `You are adding a ${MODULE_WORDS[module]} ${kind === "express" ? "Express Mock" : "Module Mock"}. It starts as a Draft.`;
  return "Choose a Module and a Test Kind to open the form.";
}

function ChosenLine(chosen: Readonly<Chosen>): ReactNode {
  return <p aria-live="polite">{chosenWords(chosen)}</p>;
}

export function Chooser(): ReactNode {
  const [chosen, setChosen] = useState<Chosen>({ module: null, kind: null });
  const [state, send, pending] = useActionState(createTestAction, null);
  return (
    <form action={send} className={styles["chooser"]}>
      <ModuleStep
        module={chosen.module}
        setModule={(module) => {
          setChosen((now) => ({ ...now, module }));
        }}
      />
      {chosen.module === "listening" ? null : (
        <KindStep
          module={chosen.module}
          kind={chosen.kind}
          setKind={(kind) => {
            setChosen((now) => ({ ...now, kind }));
          }}
        />
      )}
      <ChosenLine {...chosen} />
      {state !== null && !state.ok ? (
        <p className={styles["problemLine"]}>{state.error.message}</p>
      ) : null}
      <div className={styles["addAnswer"]}>
        <Button type="submit" variant="ink" disabled={!canOpen(chosen) || pending}>
          {pending ? "Opening…" : "Open the form"}
          <ArrowRight aria-hidden="true" />
        </Button>
        <Link href="/admin/tests/import" className={styles["back"]}>
          <Upload aria-hidden="true" width={16} height={16} /> Or import a Test from a file
        </Link>
      </div>
    </form>
  );
}
