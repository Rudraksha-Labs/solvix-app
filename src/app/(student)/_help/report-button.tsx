"use client";

import { MessageCircleQuestionMark } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/form/button";

import { openMyTicket } from "./actions";
import { ReportProblem, type HelpSpotValue } from "./report-problem";
import { HELP_WORDS } from "./words";

/**
 * "Report a problem" as a button of its own, for a place outside the Student frame: the Listening
 * message for a recording that cannot be played (ticket 25) opens it with the Test filled in.
 * Inside the test nothing moves (11.4); focus comes back to the button.
 */
export function ReportButton({
  spot,
  still = false,
  variant = "ghost",
}: Readonly<{ spot: HelpSpotValue; still?: boolean; variant?: "ghost" | "primary" }>): ReactNode {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button
        ref={button}
        variant={variant}
        onClick={() => {
          setOpen(true);
        }}
      >
        <MessageCircleQuestionMark aria-hidden="true" strokeWidth={2.4} />
        {HELP_WORDS.title}
      </Button>
      <ReportProblem
        open={open}
        onOpenChange={setOpen}
        spot={spot}
        send={openMyTicket}
        still={still}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          button.current?.focus({ preventScroll: true });
        }}
      />
    </>
  );
}
