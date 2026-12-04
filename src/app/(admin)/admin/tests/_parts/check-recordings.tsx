"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { useToast } from "@/components/toast/toast";

import { checkRecordingsAction } from "../actions";
import { checkedWords } from "./recording-words";

/**
 * "Check the recordings again" (story 220): asks the server to check every recording of the
 * Test now, says what it found in a toast, and shows the page again with the answer.
 */
export function CheckRecordings({ testId }: Readonly<{ testId: string }>): ReactNode {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const check = (): void => {
    const data = new FormData();
    data.set("testId", testId);
    start(async () => {
      const answer = await checkRecordingsAction(null, data);
      const words = checkedWords(answer?.ok === true && "ok" in answer.data ? answer.data : null);
      toast.show(words.text, words.failed ? "failed" : "done");
      router.refresh();
    });
  };
  return (
    <Button variant="ghost" small disabled={pending} onClick={check}>
      <RefreshCw aria-hidden="true" />
      {pending ? "Checking…" : "Check the recordings again"}
    </Button>
  );
}
