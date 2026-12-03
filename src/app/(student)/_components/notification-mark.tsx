import type { ReactNode } from "react";

import type { NotificationKind } from "@/lib/forms/notifications";

import styles from "./notifications.module.css";

/** The colour a kind's mark sits on (design system 2.3 and 10.16). */
type Colour = "brand" | "reading" | "listening" | "writing" | "speaking" | "gold";

const LOOK: Readonly<Record<NotificationKind, { colour: Colour; glyph: ReactNode }>> = {
  allowance: {
    colour: "brand",
    glyph: (
      <path
        fillRule="evenodd"
        d="M24 6a18 18 0 1 1 0 36 18 18 0 0 1 0-36zm0 11a7 7 0 1 0 0 14 7 7 0 0 0 0-14z"
      />
    ),
  },
  marking: {
    colour: "writing",
    glyph: (
      <path
        d="M9 26l10 10 20-23"
        fill="none"
        stroke="currentColor"
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
  band: {
    colour: "writing",
    glyph: (
      <path
        d="M8 40l3-11L31 9l8 8-20 20zM34 6l8 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
  request: {
    colour: "gold",
    glyph: <path d="M5 13h38v8a3.5 3.5 0 0 0 0 7v8H5v-8a3.5 3.5 0 0 0 0-7z" />,
  },
  "premium-ending": {
    colour: "gold",
    glyph: (
      <path
        fillRule="evenodd"
        d="M24 5a19 19 0 1 1 0 38 19 19 0 0 1 0-38zm-3 9v12.5l9 6 3-4.5-6-4V14z"
      />
    ),
  },
  link: {
    colour: "speaking",
    glyph: (
      <g fill="none" stroke="currentColor" strokeWidth="6">
        <rect x="5" y="15" width="24" height="18" rx="9" />
        <rect x="19" y="15" width="24" height="18" rx="9" />
      </g>
    ),
  },
  trial: { colour: "gold", glyph: <path d="M11 5h26v6L28 24l9 13v6H11v-6l9-13-9-13z" /> },
  tests: {
    colour: "reading",
    glyph: (
      <>
        <rect x="6" y="6" width="16" height="16" rx="5" />
        <rect x="26" y="6" width="16" height="16" rx="8" />
        <rect x="6" y="26" width="16" height="16" rx="8" />
        <rect x="26" y="26" width="16" height="16" rx="5" />
      </>
    ),
  },
  support: {
    colour: "listening",
    glyph: (
      <path d="M8 9h32a4 4 0 0 1 4 4v17a4 4 0 0 1-4 4H23l-10 8v-8H8a4 4 0 0 1-4-4V13a4 4 0 0 1 4-4z" />
    ),
  },
};

/** The colour of a kind, for the row's edge. */
export function kindColour(kind: NotificationKind): Colour {
  return LOOK[kind].colour;
}

/** A drawn mark for each kind, in one colour, like the Modules' shapes (design system 10.16). */
export function NotificationMark({ kind }: Readonly<{ kind: NotificationKind }>): ReactNode {
  return (
    <span className={styles["mark"]} data-m={LOOK[kind].colour}>
      <svg viewBox="0 0 48 48" aria-hidden="true" fill="currentColor">
        {LOOK[kind].glyph}
      </svg>
    </span>
  );
}
