"use client";

import { ChevronDown, ChevronUp, Trash2, Upload } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { FieldError } from "@/components/form/text-field";
import { BrowserImage } from "@/components/ui/browser-image";
import { PaymentMark } from "@/components/ui/payment-mark";
import {
  METHOD_NAME_MAX,
  METHOD_STEPS_MAX,
  PROVIDER_IDS,
  PROVIDERS,
} from "@/lib/forms/payment-methods";

import { fieldProblem } from "./parts";
import styles from "./payment-methods.module.css";
import { sendPaymentPicture } from "./send-picture";
import type { SettingSave } from "./use-setting-save";
import { withPaymentApp, type MethodFields } from "./words";

/**
 * One Payment Method's card in Settings › Premium (Payment Methods work, ticket 02; stories 2 to
 * 12; prototype: Admin Settings, Payment methods): its number, its logo and name, move up and
 * down; the payment picture with Upload or Replace beside the fields; the payment app, the name
 * (filled in from the app), the steps with their limit; Remove.
 */

export type CardProps = {
  readonly method: MethodFields;
  readonly index: number;
  readonly count: number;
  /** The address to show the method's picture, once it has one. */
  readonly pictureUrl: string | undefined;
  readonly problem: SettingSave["problem"];
  readonly change: (method: MethodFields) => void;
  readonly picked: (fileId: string, previewUrl: string) => void;
  readonly move: (by: -1 | 1) => void;
  readonly remove: () => void;
};

const shownName = (method: MethodFields) =>
  method.name.trim() === "" ? "New payment method" : method.name;

function Top({ method, index, count, move }: Readonly<CardProps>): ReactNode {
  const name = shownName(method);
  return (
    <div className={styles["top"]}>
      <span className={styles["num"]} aria-hidden="true">
        {index + 1}
      </span>
      <h4 className={styles["title"]}>
        <PaymentMark provider={method.provider} name={name} />
      </h4>
      <Button
        variant="ghost"
        small
        className={styles["icon"]}
        aria-label={`Move ${name} up`}
        disabled={index === 0}
        onClick={() => {
          move(-1);
        }}
      >
        <ChevronUp aria-hidden="true" strokeWidth={2.4} />
      </Button>
      <Button
        variant="ghost"
        small
        className={styles["icon"]}
        aria-label={`Move ${name} down`}
        disabled={index === count - 1}
        onClick={() => {
          move(1);
        }}
      >
        <ChevronDown aria-hidden="true" strokeWidth={2.4} />
      </Button>
    </div>
  );
}

function usePictureSend(picked: CardProps["picked"]) {
  const [sending, setSending] = useState<{ busy: boolean; problem: string | undefined }>({
    busy: false,
    problem: undefined,
  });
  const send = (file: File): void => {
    setSending({ busy: true, problem: undefined });
    void sendPaymentPicture(file).then((sent) => {
      setSending({ busy: false, problem: sent.ok ? undefined : sent.problem });
      if (sent.ok) picked(sent.fileId, sent.previewUrl);
    });
  };
  return { ...sending, send };
}

function Frame({ method, pictureUrl }: Readonly<CardProps>): ReactNode {
  return (
    <div className={styles["frame"]} data-empty={pictureUrl === undefined ? "true" : undefined}>
      {pictureUrl === undefined ? (
        <span>{method.pictureFileId === "" ? "No picture yet" : "Saved picture"}</span>
      ) : (
        <BrowserImage
          src={pictureUrl}
          alt={`Payment picture for ${shownName(method)}`}
          width={600}
          height={740}
          unoptimized
          className={styles["qr"]}
        />
      )}
    </div>
  );
}

/** Upload or Replace: a label that looks like a button, for the hidden file field after it. */
function Chooser({
  id,
  busy,
  has,
  wrong,
  send,
}: Readonly<{
  id: string;
  busy: boolean;
  has: boolean;
  wrong: string | undefined;
  send: (file: File) => void;
}>): ReactNode {
  return (
    <>
      <label className={styles["upload"]} htmlFor={id} data-busy={busy ? "true" : undefined}>
        <Upload aria-hidden="true" strokeWidth={2.4} />
        {busy ? "Uploading…" : has ? "Replace the picture" : "Upload a picture"}
      </label>
      <input
        id={id}
        type="file"
        className={styles["file"]}
        accept="image/png,image/jpeg,image/webp"
        disabled={busy}
        aria-labelledby={`${id}-l`}
        {...fieldProblem(id, wrong, `${id}-h`)}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file !== undefined) send(file);
          event.currentTarget.value = "";
        }}
      />
    </>
  );
}

function Picture(props: Readonly<CardProps>): ReactNode {
  const { busy, problem, send } = usePictureSend(props.picked);
  const id = `pm-picture-${props.method.id}`;
  const wrong = problem ?? props.problem(`paymentMethods.${String(props.index)}.pictureFileId`);
  return (
    <div className={styles["picture"]}>
      <span className={styles["label"]} id={`${id}-l`}>
        Payment picture
      </span>
      <Frame {...props} />
      <Chooser {...{ id, busy, wrong, send }} has={props.method.pictureFileId !== ""} />
      <span className={styles["hint"]} id={`${id}-h`}>
        The picture from your payment app, with the QR code and the name on it. The steps you write
        show under it. PNG, JPG or WebP, at most 2 MB.
      </span>
      {wrong === undefined ? null : <FieldError id={id} error={wrong} />}
    </div>
  );
}

function AppField({ method, index, problem, change }: Readonly<CardProps>): ReactNode {
  const id = `pm-app-${method.id}`;
  const wrong = problem(`paymentMethods.${String(index)}.provider`);
  return (
    <div className={styles["field"]}>
      <label className={styles["label"]} htmlFor={id}>
        Payment app
      </label>
      <select
        id={id}
        className={styles["inp"]}
        value={method.provider}
        {...fieldProblem(id, wrong, `${id}-h`)}
        onChange={(event) => {
          const chosen = PROVIDER_IDS.find((each) => each === event.currentTarget.value);
          if (chosen !== undefined) change(withPaymentApp(method, chosen));
        }}
      >
        {PROVIDER_IDS.map((each) => (
          <option key={each} value={each}>
            {PROVIDERS[each].label}
          </option>
        ))}
      </select>
      <span className={styles["hint"]} id={`${id}-h`}>
        Its logo shows beside the name.
      </span>
      {wrong === undefined ? null : <FieldError id={id} error={wrong} />}
    </div>
  );
}

function NameField({ method, index, problem, change }: Readonly<CardProps>): ReactNode {
  const id = `pm-name-${method.id}`;
  const wrong = problem(`paymentMethods.${String(index)}.name`);
  return (
    <div className={styles["field"]}>
      <label className={styles["label"]} htmlFor={id}>
        Name
      </label>
      <input
        id={id}
        className={styles["inp"]}
        maxLength={METHOD_NAME_MAX}
        value={method.name}
        {...fieldProblem(id, wrong, `${id}-h`)}
        onChange={(event) => {
          change({ ...method, name: event.currentTarget.value });
        }}
      />
      <span className={styles["hint"]} id={`${id}-h`}>
        As Students see it. Filled in from the payment app; change it if you like, for example
        &quot;NIC Asia (Fonepay)&quot;.
      </span>
      {wrong === undefined ? null : <FieldError id={id} error={wrong} />}
    </div>
  );
}

function StepsField({ method, index, problem, change }: Readonly<CardProps>): ReactNode {
  const id = `pm-steps-${method.id}`;
  const wrong = problem(`paymentMethods.${String(index)}.steps`);
  return (
    <div className={styles["field"]}>
      <label className={styles["label"]} htmlFor={id}>
        How to pay with it
      </label>
      <textarea
        id={id}
        className={`${styles["inp"] ?? ""} ${styles["area"] ?? ""}`}
        rows={4}
        maxLength={METHOD_STEPS_MAX}
        value={method.steps}
        {...fieldProblem(id, wrong, `${id}-h`)}
        onChange={(event) => {
          change({ ...method, steps: event.currentTarget.value });
        }}
      />
      <span className={styles["hint"]} id={`${id}-h`}>
        {method.steps.length} of {METHOD_STEPS_MAX} characters. Shown under the picture. One step on
        each line, so the pop-up fits a phone without scrolling.
      </span>
      {wrong === undefined ? null : <FieldError id={id} error={wrong} />}
    </div>
  );
}

export function MethodCard(props: Readonly<CardProps>): ReactNode {
  return (
    <article className={styles["card"]} aria-label={`Payment method ${String(props.index + 1)}`}>
      <Top {...props} />
      <div className={styles["body"]}>
        <Picture {...props} />
        <div className={styles["fields"]}>
          <AppField {...props} />
          <NameField {...props} />
          <StepsField {...props} />
          <div className={styles["end"]}>
            <Button
              variant="danger"
              small
              aria-label={`Remove ${shownName(props.method)}`}
              onClick={props.remove}
            >
              <Trash2 aria-hidden="true" strokeWidth={2.4} />
              Remove
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}
