"use client";

import { RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { BrowserImage } from "@/components/ui/browser-image";

import styles from "./diagram.module.css";
import { EnlargePicture } from "./enlarge-picture";

/**
 * A Diagram Label Completion group's picture (ticket 09; spec stories 63 to 66 and 68; design
 * system 10.10 `.figbox`, as Writing's picture): described for a screen reader by the group's
 * instruction, with a small "Open larger" button in its corner (the picture then fills the
 * screen, to be zoomed in; owner, 8 December 2026). It comes by a short-lived address signed for this Attempt, never a public link. One that
 * cannot be had or does not load says so in words, with "Try again", never a blank space.
 */

export const DIAGRAM = {
  open: "Open larger",
  title: "The diagram",
  failed: "The diagram did not load.",
  again: "Try again",
} as const;

/** A picture's natural size is not known; these keep its shape while it loads. */
const SIZE = { width: 720, height: 480 } as const;

function Failed({ onAgain }: Readonly<{ onAgain: () => void }>): ReactNode {
  return (
    <div className={styles["failed"]} role="status">
      <p>{DIAGRAM.failed}</p>
      <button type="button" className={styles["tool"]} onClick={onAgain}>
        <RotateCw aria-hidden="true" strokeWidth={2.4} />
        {DIAGRAM.again}
      </button>
    </div>
  );
}

/**
 * Whether the picture failed, how many times it was tried, and trying again. Trying again also
 * asks the server for a new address, as the old one may have run out; only the address that
 * failed counts as failed, so the new one shows as soon as it comes (decision 249). A running
 * test keeps its answers, clock and recording through that refresh.
 */
function useTries(src: string | null) {
  const router = useRouter();
  const [state, setState] = useState<{ tries: number; failedSrc: string | null }>({
    tries: 0,
    failedSrc: null,
  });
  return {
    tries: state.tries,
    failed: src !== null && state.failedSrc === src,
    fail: (): void => {
      setState((now) => ({ ...now, failedSrc: src }));
    },
    again: (): void => {
      setState((now) => ({ tries: now.tries + 1, failedSrc: null }));
      router.refresh();
    },
  };
}

export function Diagram({ src, alt }: Readonly<{ src: string | null; alt: string }>): ReactNode {
  const { tries, failed, fail, again } = useTries(src);
  return (
    <figure className={styles["figure"]}>
      {src === null || failed ? (
        <Failed onAgain={again} />
      ) : (
        <EnlargePicture src={src} alt={alt} label={DIAGRAM.open} title={DIAGRAM.title}>
          <BrowserImage key={tries} src={src} alt={alt} unoptimized {...SIZE} onError={fail} />
        </EnlargePicture>
      )}
    </figure>
  );
}
