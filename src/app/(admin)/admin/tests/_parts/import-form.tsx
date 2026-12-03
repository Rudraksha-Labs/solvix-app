"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode, type SubmitEvent } from "react";

import { Button } from "@/components/form/button";
import { IMPORT_ACCEPT } from "@/lib/forms/test-import";

import styles from "./bank.module.css";
import { ImportReportView } from "./import-report";
import { sendImport, type Sent } from "./send-import";

type Shown = { readonly kind: "idle" | "sending" } | Sent;

const NOTHING_CHOSEN = "Choose a .zip, or the files of one Test folder, first.";

function Picker({ onPick }: Readonly<{ onPick: (files: readonly File[]) => void }>): ReactNode {
  return (
    <>
      <label className={styles["label"]} htmlFor="im-file">
        A .zip, or the files of one Test folder
      </label>
      <input
        id="im-file"
        className={styles["file"]}
        type="file"
        multiple
        accept={IMPORT_ACCEPT}
        aria-describedby="im-file-h"
        onChange={(event) => {
          onPick([...(event.currentTarget.files ?? [])]);
        }}
      />
      <p id="im-file-h" className={styles["hint"]}>
        A .zip may hold one Test folder or many, at most 200 MB. Or choose a folder&apos;s test.json
        with its pictures (PNG, JPG, WebP, 2 MB each) and recordings (MP3, M4A, 50 MB each)
        together.
      </p>
    </>
  );
}

function Outcome({ shown }: Readonly<{ shown: Shown }>): ReactNode {
  if ("kind" in shown) return null;
  return shown.ok ? (
    <ImportReportView report={shown.report} />
  ) : (
    <p className={styles["refusal"]}>{shown.problem}</p>
  );
}

type Importing = {
  readonly shown: Shown;
  readonly pick: (files: readonly File[]) => void;
  readonly submit: (event: SubmitEvent<HTMLFormElement>) => void;
};

async function sendAndShow(
  files: readonly File[],
  show: (shown: Shown) => void,
  refresh: () => void,
): Promise<void> {
  show({ kind: "sending" });
  show(await sendImport(files));
  refresh();
}

/** The chosen files and what came back; sending refreshes the recent imports. */
function useImport(): Importing {
  const router = useRouter();
  const [files, setFiles] = useState<readonly File[]>([]);
  const [shown, setShown] = useState<Shown>({ kind: "idle" });
  return {
    shown,
    pick: setFiles,
    submit: (event) => {
      event.preventDefault();
      if (files.length === 0) setShown({ ok: false, problem: NOTHING_CHOSEN });
      else
        void sendAndShow(files, setShown, () => {
          router.refresh();
        });
    },
  };
}

/**
 * Choosing what to import (story 211; prototype: Import a Test): one `.zip` of one Test folder
 * or many, or the files of one Test folder chosen together. The report comes back on the page.
 */
export function ImportForm(): ReactNode {
  const { shown, pick, submit } = useImport();
  const sending = "kind" in shown && shown.kind === "sending";
  return (
    <>
      <form className={styles["card"]} onSubmit={submit} aria-labelledby="im-choose">
        <h2 id="im-choose">Choose what to import</h2>
        <Picker onPick={pick} />
        <Button type="submit" variant="ink" small disabled={sending}>
          {sending ? "Importing…" : "Import"}
        </Button>
      </form>
      <div aria-live="polite">
        <Outcome shown={shown} />
      </div>
    </>
  );
}
