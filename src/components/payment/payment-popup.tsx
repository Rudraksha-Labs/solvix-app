"use client";

import { Check } from "lucide-react";
import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { BrowserImage } from "@/components/ui/browser-image";
import { PaymentMark } from "@/components/ui/payment-mark";
import type { PaymentShown } from "@/lib/forms/payment-methods";

import styles from "./payment-popup.module.css";
import { useSwipe } from "./use-swipe";

/**
 * The payment pop-up (Payment Methods work, ticket 03; stories 28 to 30 and 36 to 40; decisions
 * 242 and 243; prototype: the pop-up): "Choose how to pay" (one method: "How to pay") and the
 * cross; the logo buttons of every method, the one shown marked with a tick as well as colour
 * (DS-4); one slide for each method, its payment picture at its own shape and its steps under
 * it; then dots. No Done button: the cross, Escape or a tap outside closes it, and focus goes
 * back to what opened it (DS-18). It never scrolls: the picture's largest height is the room left
 * by the head, the logo buttons, the tallest steps and the dots, so no slide moves the others.
 * Shared by the Premium Request page and the Admin's "See what Students see".
 */

export type PopupProps = {
  readonly methods: readonly PaymentShown[];
  /** The method shown, or null while the pop-up is closed. */
  readonly at: number | null;
  readonly onAt: (index: number) => void;
  readonly onClose: () => void;
};

const clamp = (index: number, count: number) => Math.max(0, Math.min(count - 1, index));

/** A slide's height besides its picture: its steps, the gap and its padding. */
function besidesPicture(slide: Element): number {
  const picture = slide.firstElementChild;
  const height = slide.getBoundingClientRect().height;
  return height - (picture?.getBoundingClientRect().height ?? 0);
}

/**
 * The largest height a picture may have (decision 243): the pop-up's largest height less what it
 * holds besides the slides, less the most any slide holds besides its picture, so every slide
 * fits and none moves the others.
 */
function fitPicture(track: HTMLElement): void {
  const dialog = track.closest<HTMLElement>("[role=dialog]");
  if (dialog === null) return;
  const most = Number.parseFloat(getComputedStyle(dialog).maxHeight);
  const chrome = dialog.scrollHeight - track.getBoundingClientRect().height;
  const slides = Math.max(0, ...[...track.children].map(besidesPicture));
  const room = Math.max(0, Math.floor(most - chrome - slides));
  if (Number.isFinite(room)) track.style.setProperty("--pay-picture-max", `${String(room)}px`);
}

function useFit(track: RefObject<HTMLDivElement | null>, open: boolean): void {
  useLayoutEffect(() => {
    const shown = track.current;
    if (!open || shown === null) return undefined;
    const fit = () => {
      fitPicture(shown);
    };
    fit();
    const watching = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    const dialog = shown.closest("[role=dialog]");
    if (dialog !== null) watching?.observe(dialog);
    watching?.observe(shown);
    window.addEventListener("resize", fit);
    return () => {
      watching?.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [track, open]);
}

function Tabs({ methods, at, onAt }: Readonly<PopupProps & { at: number }>): ReactNode {
  return (
    <div className={styles["tabs"]} role="tablist" aria-label="Ways to pay">
      {methods.map((method, index) => (
        <button
          key={method.id}
          type="button"
          role="tab"
          id={`pay-tab-${String(index)}`}
          aria-controls={`pay-slide-${String(index)}`}
          aria-selected={index === at}
          aria-label={method.name}
          tabIndex={index === at ? 0 : -1}
          className={styles["tab"]}
          onClick={() => {
            onAt(index);
          }}
        >
          <PaymentMark provider={method.provider} name={method.name} size="sm" />
          {index === at ? (
            <Check aria-hidden="true" strokeWidth={3} className={styles["tick"]} />
          ) : null}
        </button>
      ))}
    </div>
  );
}

function Slide({
  method,
  index,
  shown,
  many,
}: Readonly<{ method: PaymentShown; index: number; shown: boolean; many: boolean }>): ReactNode {
  return (
    <section
      id={`pay-slide-${String(index)}`}
      className={styles["slide"]}
      role={many ? "tabpanel" : "group"}
      aria-labelledby={many ? `pay-tab-${String(index)}` : undefined}
      aria-label={many ? undefined : method.name}
      aria-hidden={shown ? undefined : true}
      inert={!shown}
    >
      <div className={styles["qr"]}>
        {method.pictureUrl === null ? (
          <p className={styles["missing"]}>The payment picture is not here yet.</p>
        ) : (
          <BrowserImage
            src={method.pictureUrl}
            alt={`Payment picture for ${method.name}, with its QR code`}
            width={600}
            height={740}
            unoptimized
            className={styles["picture"]}
          />
        )}
      </div>
      {method.steps === "" ? null : (
        <p className={styles["steps"]} data-steps="true">
          {method.steps}
        </p>
      )}
    </section>
  );
}

function Body({ methods, at, onAt }: Readonly<PopupProps & { at: number }>): ReactNode {
  const track = useRef<HTMLDivElement | null>(null);
  const many = methods.length > 1;
  useFit(track, true);
  const swipe = useSwipe(track, { at, count: methods.length }, onAt);
  useLayoutEffect(() => {
    track.current?.style.setProperty("--pay-at", String(at));
  }, [at]);
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!many || by === undefined) return;
    event.preventDefault();
    onAt(clamp(at + by, methods.length));
  };
  return (
    <div className={styles["pop"]} onKeyDown={keys}>
      {many ? <Tabs methods={methods} at={at} onAt={onAt} onClose={() => undefined} /> : null}
      <div className={styles["carousel"]}>
        <div
          ref={track}
          className={styles["track"]}
          data-at={at}
          aria-label={many ? "Swipe to see the other ways to pay" : undefined}
          role={many ? "group" : undefined}
          {...swipe}
        >
          {methods.map((method, index) => (
            <Slide key={method.id} method={method} index={index} shown={index === at} many={many} />
          ))}
        </div>
      </div>
      {many ? <Dots methods={methods} at={at} /> : null}
    </div>
  );
}

/** One dot for each method; the shown one is long (decorative: the tabs say which is shown). */
function Dots({
  methods,
  at,
}: Readonly<{ methods: readonly PaymentShown[]; at: number }>): ReactNode {
  return (
    <div className={styles["dots"]} aria-hidden="true">
      {methods.map((method, index) => (
        <span key={method.id} data-on={index === at ? "true" : undefined} />
      ))}
    </div>
  );
}

/** What had the focus when the pop-up opened (a tile), to give it back when it closes (DS-18). */
function useOpener(open: boolean): () => void {
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement ? active : null;
  }, [open]);
  return () => {
    opener.current?.focus();
  };
}

export function PaymentPopup(props: Readonly<PopupProps>): ReactNode {
  const { methods, at, onClose } = props;
  const open = at !== null && methods.length > 0;
  const giveBack = useOpener(open);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        giveBack();
      }}
      title={methods.length > 1 ? "Choose how to pay" : "How to pay"}
      student
      sheet
      pay
    >
      {open ? <Body {...props} at={clamp(at, methods.length)} /> : null}
    </Dialog>
  );
}
