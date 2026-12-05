"use client";

import { PenLine } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/form/button";

import { useHelp } from "../../_help/help-context";
import { HELP_WORDS } from "../../_help/words";

/** "Report a problem" at the top of My tickets: the frame's own dialog (prototype: My tickets). */
export function ReportAgain(): ReactNode {
  const help = useHelp();
  if (help === null) return null;
  return (
    <Button small onClick={help.open}>
      <PenLine aria-hidden="true" strokeWidth={2.4} />
      {HELP_WORDS.title}
    </Button>
  );
}
