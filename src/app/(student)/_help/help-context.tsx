"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { openMyTicket } from "./actions";
import styles from "./help.module.css";
import { HelpMark } from "./help-mark";
import { ReportProblem, type HelpSpotValue } from "./report-problem";
import { HELP_WORDS, subjectForPath } from "./words";

/**
 * The Help button and the page's place in a report (ticket 41; stories 165 to 167; design system
 * 10.19). The frame holds one "Report a problem" for every Student page; a page says what it is
 * about where it knows more (a Result's Attempt and questions, a start page's Test) with
 * `HelpSpot`; anything on the page may open it with `useHelp`. The Help button sits at the bottom
 * right, clear of the bottom bar; the running test and the sign-up and log-in pages are outside
 * this frame, so it is never there.
 */

type Help = { readonly open: () => void; readonly setSpot: (spot: HelpSpotValue | null) => void };

const HelpContext = createContext<Help | null>(null);

/** Opens "Report a problem" from anywhere on a Student page; null outside the frame. */
export function useHelp(): Help | null {
  return useContext(HelpContext);
}

/** Says where a report from this page is from, while the page is shown. */
export function HelpSpot(spot: Readonly<HelpSpotValue>): null {
  const help = useHelp();
  const { subject, attemptId, testId, questions } = spot;
  useEffect(() => {
    help?.setSpot({ subject, attemptId, testId, questions });
    return () => {
      help?.setSpot(null);
    };
  }, [help, subject, attemptId, testId, questions]);
  return null;
}

function HelpButton({
  open,
  button,
}: Readonly<{ open: () => void; button: React.Ref<HTMLButtonElement> }>) {
  return (
    <button
      ref={button}
      type="button"
      className={styles["fab"]}
      aria-label={HELP_WORDS.button}
      title={HELP_WORDS.button}
      aria-haspopup="dialog"
      onClick={open}
    >
      <HelpMark />
    </button>
  );
}

/** The frame's "Report a problem": the page's spot, with what it is about from the address. */
function PageReport({
  spot,
  ...props
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spot: HelpSpotValue | null;
  onCloseAutoFocus: (event: Event) => void;
}>): ReactNode {
  const fromPath = subjectForPath(usePathname());
  const subject = spot?.subject ?? fromPath;
  return <ReportProblem {...props} spot={{ ...spot, subject }} send={openMyTicket} />;
}

/** Whether the dialog is open, the page's spot, and the context's way to change both. */
function useHelpState() {
  const [open, setOpen] = useState(false);
  const [spot, setSpot] = useState<HelpSpotValue | null>(null);
  const help = useMemo<Help>(
    () => ({
      open: () => {
        setOpen(true);
      },
      setSpot,
    }),
    [],
  );
  return { open, setOpen, spot, help };
}

export function HelpProvider({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  const button = useRef<HTMLButtonElement>(null);
  const { open, setOpen, spot, help } = useHelpState();
  return (
    <HelpContext.Provider value={help}>
      {children}
      <div className={styles["slot"]}>
        <HelpButton open={help.open} button={button} />
      </div>
      <PageReport
        open={open}
        onOpenChange={setOpen}
        spot={spot}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          button.current?.focus({ preventScroll: true });
        }}
      />
    </HelpContext.Provider>
  );
}
