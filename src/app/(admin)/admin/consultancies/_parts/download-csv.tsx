"use client";

import { Download } from "lucide-react";
import { useTransition, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { useToast } from "@/components/toast/toast";

import { SOMETHING_WRONG } from "../../../../(auth)/_components/refusal";
import { studentsCsvAction } from "../actions";
import { downloadedWords, type CsvResult } from "./words";

type CsvAnswer = Awaited<ReturnType<typeof studentsCsvAction>>;

/** The file in the answer, or null when there is none. */
function csvFile(answer: CsvAnswer | null): Extract<CsvResult, { ok: true }> | null {
  if (answer?.ok !== true || "problem" in answer.data || !answer.data.ok) return null;
  return answer.data;
}

/** Save the text as a file in the browser: nothing is put on a public link. */
function saveFile(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** "Download CSV" (story 197): the Consultancy's Students, made on the server for an Admin. */
export function DownloadCsv({ consultancyId }: Readonly<{ consultancyId: string }>): ReactNode {
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const download = (): void => {
    startTransition(async () => {
      const data = new FormData();
      data.set("consultancyId", consultancyId);
      const file = csvFile(await studentsCsvAction(null, data).catch(() => null));
      if (file === null) {
        toast.show(SOMETHING_WRONG, "failed");
        return;
      }
      saveFile(file.fileName, file.csv);
      toast.show(downloadedWords(file.fileName, file.count), "done");
    });
  };
  return (
    <Button variant="ghost" small onClick={download} disabled={pending}>
      <Download aria-hidden="true" strokeWidth={2.2} />
      {pending ? "Preparing…" : "Download CSV"}
    </Button>
  );
}
