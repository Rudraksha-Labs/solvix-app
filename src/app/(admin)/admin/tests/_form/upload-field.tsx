"use client";

import { useState, type ReactNode } from "react";

import { Field } from "./bits";
import { useForm } from "./form-context";
import styles from "./form.module.css";
import { fileNameFor, sendFormFile } from "./send-file";

/**
 * Choosing a file in the form (stories 219 and 221): it is sent at once under the name the form
 * gives it, then named in the work; what the server refused is said under the field.
 */

type Sending = { readonly busy: boolean; readonly problems: readonly string[] };

type UploadProps = {
  readonly label: string;
  readonly hint: string;
  readonly accept: string;
  /** The file's name in the Test without its ending, such as "part-1-audio". */
  readonly stem: string;
  readonly onAdded: (name: string) => void;
};

function useSend(
  stem: string,
  onAdded: (name: string) => void,
): Sending & { send: (file: File) => void } {
  const { testId, addFile } = useForm();
  const [sending, setSending] = useState<Sending>({ busy: false, problems: [] });
  const send = (file: File): void => {
    setSending({ busy: true, problems: [] });
    void sendFormFile(testId, fileNameFor(stem, file), file).then((sent) => {
      setSending({ busy: false, problems: sent.ok ? [] : sent.problems });
      if (!sent.ok) return;
      addFile(sent.name, sent.url);
      onAdded(sent.name);
    });
  };
  return { ...sending, send };
}

export function UploadField({
  label,
  hint,
  accept,
  stem,
  onAdded,
}: Readonly<UploadProps>): ReactNode {
  const { busy, problems, send } = useSend(stem, onAdded);
  return (
    <>
      <Field label={label} hint={hint}>
        {(id, hintId) => (
          <input
            id={id}
            type="file"
            className={styles["file"]}
            accept={accept}
            aria-describedby={hintId}
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file !== undefined) send(file);
            }}
          />
        )}
      </Field>
      <div aria-live="polite">
        {busy ? <span className={styles["hint"]}>Uploading…</span> : null}
        {problems.map((problem) => (
          <p key={problem} className={styles["problemLine"]}>
            {problem}
          </p>
        ))}
      </div>
    </>
  );
}
