"use client";

import { CircleCheck, CircleX, Link2, Clock3 } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";

import { Button } from "@/components/form/button";

import { testAiConnection } from "./actions";
import styles from "./settings.module.css";
import { connectionWords, type AiProviderFields, type Tested } from "./words";

/**
 * "Test the connection" (story 245): sends the provider, model and key on the page (the saved
 * key when none is pasted) for a tiny request, and says whether it worked in plain words. A
 * change of provider clears the last answer.
 */
export function ConnectionTest({ draft }: Readonly<{ draft: AiProviderFields }>): ReactNode {
  const { tested, pending, test } = useConnectionTest(draft);
  return (
    <div className={styles["keyLine"]}>
      <Button variant="ghost" small disabled={pending} onClick={test}>
        <Link2 aria-hidden="true" strokeWidth={2.2} />
        Test the connection
      </Button>
      <span aria-live="polite">
        {pending ? <Status ok={null} words="Testing…" /> : null}
        {!pending && tested !== null ? <Status ok={tested.ok} words={tested.words} /> : null}
      </span>
    </div>
  );
}

function draftData(draft: AiProviderFields): FormData {
  const data = new FormData();
  data.set("value", JSON.stringify(draft));
  return data;
}

type Shown = { readonly tested: Tested | null; readonly provider: AiProviderFields["provider"] };

/** The last answer, for the provider it was asked about; another provider clears it. */
function useConnectionTest(draft: AiProviderFields) {
  const [shown, setShown] = useState<Shown>({ tested: null, provider: draft.provider });
  const [pending, startTransition] = useTransition();
  return {
    tested: shown.provider === draft.provider ? shown.tested : null,
    pending,
    test: () => {
      startTransition(async () => {
        const answer = connectionWords(await testAiConnection(null, draftData(draft)));
        setShown({ tested: answer, provider: draft.provider });
      });
    },
  };
}

function Status({ ok, words }: Readonly<{ ok: boolean | null; words: string }>): ReactNode {
  const Icon = ok === null ? Clock3 : ok ? CircleCheck : CircleX;
  const kind = ok === null ? "wait" : ok ? "ok" : "bad";
  return (
    <span className={styles["state"]} data-kind={kind} role="status">
      <Icon aria-hidden="true" strokeWidth={2.4} />
      {words}
    </span>
  );
}
