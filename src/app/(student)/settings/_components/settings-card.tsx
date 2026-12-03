"use client";

import { Check } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import styles from "./settings.module.css";

/**
 * One Settings section (ticket 12; design system 10.6): a card with its heading and a small
 * "Saved" sign beside it, which each form or switch inside says once it has saved (story 15).
 * The sign is a status, read out when it changes, and goes after a few seconds.
 */

type Say = (text?: string) => void;

const SavedContext = createContext<Say>(() => undefined);

/** Say "Saved" (or other short words) in this section's sign. */
export function useSaved(): Say {
  return useContext(SavedContext);
}

const SHOWN_MS = 3000;
/** On a phone the heading takes the focus when the section opens (decision 139). */
const PHONE = "(max-width: 999px)";

function useSign(): readonly [string, Say] {
  const [text, setText] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const say = useCallback<Say>((words = "Saved") => {
    setText(words);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setText("");
    }, SHOWN_MS);
  }, []);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );
  return [text, say];
}

export function SettingsCard({
  id,
  title,
  lead,
  children,
}: Readonly<{ id: string; title: string; lead?: ReactNode; children: ReactNode }>): ReactNode {
  const [text, say] = useSign();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (window.matchMedia(PHONE).matches) heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <SavedContext value={say}>
      <section className={styles["card"]} aria-labelledby={`${id}-title`} data-section={id}>
        <div className={styles["cardHead"]}>
          <h2 id={`${id}-title`} ref={heading} tabIndex={-1}>
            {title}
          </h2>
          <span className={styles["saved"]} role="status" data-shown={text === "" ? undefined : ""}>
            {text === "" ? null : (
              <>
                <Check aria-hidden="true" strokeWidth={3} />
                {text}
              </>
            )}
          </span>
        </div>
        {lead === undefined ? null : <p className={styles["lead"]}>{lead}</p>}
        {children}
      </section>
    </SavedContext>
  );
}
