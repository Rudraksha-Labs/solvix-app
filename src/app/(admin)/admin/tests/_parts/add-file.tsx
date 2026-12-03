"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";

import type { MediaKind } from "@/lib/test-format";

import styles from "./bank.module.css";
import { addFileProblem, ADD_FILE_ACCEPT } from "./words";

type Adding = { readonly busy: boolean; readonly problems: readonly string[] };

type Target = { readonly testId: string; readonly name: string };

async function sendFile(target: Target, file: File): Promise<Adding> {
  try {
    const response = await fetch(
      `/api/admin/uploads/tests/${target.testId}/files?name=${encodeURIComponent(target.name)}`,
      {
        method: "POST",
        headers: { "content-type": file.type || "application/octet-stream" },
        body: file,
      },
    );
    const body: unknown = await response.json().catch(() => null);
    return { busy: false, problems: addFileProblem(response.status, body) };
  } catch {
    return { busy: false, problems: addFileProblem(0, null) };
  }
}

function Problems({ id, adding }: Readonly<{ id: string; adding: Adding }>): ReactNode {
  return (
    <div aria-live="polite" id={id}>
      {adding.busy ? <p className={styles["hint"]}>Adding…</p> : null}
      {adding.problems.map((problem) => (
        <p key={problem} className={styles["refusal"]}>
          {problem}
        </p>
      ))}
    </div>
  );
}

/**
 * Adding a file a Test names but did not arrive with (story 213): only that name, checked on the
 * server as an import checks it. Refusals are shown in words.
 */
export function AddFile({ testId, name, kind }: Readonly<Target & { kind: MediaKind }>): ReactNode {
  const router = useRouter();
  const id = useId();
  const [adding, setAdding] = useState<Adding>({ busy: false, problems: [] });
  const send = async (file: File): Promise<void> => {
    setAdding({ busy: true, problems: [] });
    const done = await sendFile({ testId, name }, file);
    setAdding(done);
    if (done.problems.length === 0) router.refresh();
  };
  return (
    <div>
      <label className={styles["label"]} htmlFor={id}>
        Add {name}
      </label>
      <input
        id={id}
        className={styles["file"]}
        type="file"
        accept={ADD_FILE_ACCEPT[kind]}
        disabled={adding.busy}
        aria-describedby={`${id}-p`}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file !== undefined) void send(file);
        }}
      />
      <Problems id={`${id}-p`} adding={adding} />
    </div>
  );
}
