"use client";

import { Download } from "lucide-react";
import { useTransition, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { useToast } from "@/components/toast/toast";
import type { StudentsQuery } from "@/lib/forms/students";

import { SOMETHING_WRONG } from "../../../../(auth)/_components/refusal";
import { studentsCsvAction, type StudentsCsv } from "../actions";
import { csvDoneWords } from "./list-words";

type CsvAnswer = Awaited<ReturnType<typeof studentsCsvAction>>;

/** The file in the answer, or null when there is none. */
function csvFile(answer: CsvAnswer | null): StudentsCsv | null {
  if (answer?.ok !== true || "problem" in answer.data) return null;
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

/** The filters as the CSV action takes them; defaults are left out. */
function filtersOf(query: StudentsQuery): FormData {
  const data = new FormData();
  if (query.q !== "") data.set("q", query.q);
  if (query.tier !== "all") data.set("tier", query.tier);
  if (query.consultancy !== "all") data.set("consultancy", query.consultancy);
  return data;
}

/** "Download CSV" (story 192): the Students the search and filters keep, made on the server. */
export function DownloadStudentsCsv({ query }: Readonly<{ query: StudentsQuery }>): ReactNode {
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const download = (): void => {
    startTransition(async () => {
      const file = csvFile(await studentsCsvAction(null, filtersOf(query)).catch(() => null));
      if (file === null) {
        toast.show(SOMETHING_WRONG, "failed");
        return;
      }
      saveFile(file.fileName, file.csv);
      toast.show(csvDoneWords(file.fileName, file.count), "done");
    });
  };
  return (
    <Button variant="ghost" small onClick={download} disabled={pending}>
      <Download aria-hidden="true" strokeWidth={2.2} />
      {pending ? "Preparing…" : "Download CSV"}
    </Button>
  );
}
