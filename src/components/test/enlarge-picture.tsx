"use client";

import { Maximize2 } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { BrowserImage } from "@/components/ui/browser-image";

import styles from "./enlarge-picture.module.css";

/**
 * A picture in a test that can be enlarged (a Diagram, a Writing Task 1's picture; owner,
 * 8 December 2026): a small button in the picture's corner opens it filling the screen, fitted to
 * it. A press on the picture there zooms it in, to be scrolled (or pinched on a phone), and
 * another fits it again. Escape or the close button closes it.
 */

export const ENLARGE = {
  zoomIn: "Zoom in",
  fit: "Fit to the screen",
} as const;

/** A picture's natural size is not known; these keep its shape while it loads. */
const SIZE = { width: 720, height: 480 } as const;

type Props = {
  readonly src: string;
  readonly alt: string;
  /** The corner button's name, read and shown as its tip. */
  readonly label: string;
  /** The enlarged view's title. */
  readonly title: string;
  /** The picture as shown in the page, the button drawn in its corner. */
  readonly children?: ReactNode;
};

/** The enlarged picture: fitted at first, zoomed in at a press and back at another. */
function Stage({ src, alt }: Readonly<{ src: string; alt: string }>): ReactNode {
  const [zoomed, setZoomed] = useState(false);
  return (
    <div className={styles["stage"]} data-zoomed={zoomed ? "true" : undefined}>
      <button
        type="button"
        className={styles["zoom"]}
        aria-pressed={zoomed}
        aria-label={zoomed ? ENLARGE.fit : ENLARGE.zoomIn}
        onClick={() => {
          setZoomed((now) => !now);
        }}
      >
        <BrowserImage src={src} alt={alt} unoptimized {...SIZE} />
      </button>
    </div>
  );
}

export function EnlargePicture({ src, alt, label, title, children }: Props): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles["frame"]}>
      {children}
      <button
        type="button"
        className={styles["open"]}
        aria-label={label}
        title={label}
        onClick={() => {
          setOpen(true);
        }}
      >
        <span className={styles["chip"]}>
          <Maximize2 aria-hidden="true" strokeWidth={2.4} />
        </span>
      </button>
      <Dialog open={open} onOpenChange={setOpen} title={title} student still picture>
        <Stage src={src} alt={alt} />
      </Dialog>
    </div>
  );
}
