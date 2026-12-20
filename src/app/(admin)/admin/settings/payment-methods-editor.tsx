"use client";

import { Eye, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { PaymentPopup } from "@/components/payment/payment-popup";
import { PAYMENT_METHODS_MAX, type PaymentShown } from "@/lib/forms/payment-methods";

import { MethodCard } from "./method-card";
import styles from "./payment-methods.module.css";
import type { SettingSave } from "./use-setting-save";
import { mayAddMethod, moved, newMethod, type MethodFields } from "./words";

/**
 * Payment Methods in Settings › Premium (Payment Methods work, ticket 02; stories 1 to 13;
 * prototype: Admin Settings, Payment methods): a card for each, in the order Students see them,
 * "Add a payment method" (off at five), and whatever the section puts after it.
 */

export type EditorProps = {
  readonly methods: readonly MethodFields[];
  readonly setMethods: (methods: readonly MethodFields[]) => void;
  /** The address to show each picture, by the picture's id. */
  readonly pictures: Readonly<Record<string, string>>;
  readonly addPicture: (fileId: string, url: string) => void;
  readonly problem: SettingSave["problem"];
};

function Cards(props: Readonly<EditorProps>): ReactNode {
  const { methods, setMethods } = props;
  const replace = (index: number, method: MethodFields) => {
    setMethods(methods.map((each, at) => (at === index ? method : each)));
  };
  return methods.map((method, index) => (
    <MethodCard
      key={method.id}
      {...{ method, index, count: methods.length, problem: props.problem }}
      pictureUrl={props.pictures[method.pictureFileId]}
      change={(next) => {
        replace(index, next);
      }}
      picked={(fileId, url) => {
        props.addPicture(fileId, url);
        replace(index, { ...method, pictureFileId: fileId });
      }}
      move={(by) => {
        setMethods(moved(methods, index, by));
      }}
      remove={() => {
        setMethods(methods.filter((_, at) => at !== index));
      }}
    />
  ));
}

/**
 * "See what Students see" (story 14): the Student's pop-up with the unsaved methods that have a
 * name, each picture as uploaded.
 */
function Preview({
  methods,
  pictures,
}: Readonly<Pick<EditorProps, "methods" | "pictures">>): ReactNode {
  const [at, setAt] = useState<number | null>(null);
  const shown: PaymentShown[] = methods
    .filter((method) => method.name.trim() !== "")
    .map(({ id, provider, name, steps, pictureFileId }) => ({
      ...{ id, provider, name: name.trim(), steps: steps.trim() },
      pictureUrl: pictures[pictureFileId] ?? null,
    }));
  return (
    <>
      <Button
        variant="ghost"
        small
        disabled={shown.length === 0}
        onClick={() => {
          setAt(0);
        }}
      >
        <Eye aria-hidden="true" strokeWidth={2.4} />
        See what Students see
      </Button>
      <PaymentPopup
        methods={shown}
        at={at}
        onAt={setAt}
        onClose={() => {
          setAt(null);
        }}
      />
    </>
  );
}

export function PaymentMethodsEditor(props: Readonly<EditorProps>): ReactNode {
  const { methods, setMethods } = props;
  const listProblem = props.problem("paymentMethods");
  return (
    <div className={styles["editor"]}>
      <div className={styles["head"]}>
        <h4 className={styles["headTitle"]}>Payment methods</h4>
        <p className={styles["hint"]}>
          Students see them in this order on the Premium Request page and swipe from one to the
          next. At most {PAYMENT_METHODS_MAX}.
        </p>
      </div>
      {methods.length === 0 ? (
        <p className={styles["hint"]}>
          No payment method yet. Students are told to ask Solvix before they pay.
        </p>
      ) : (
        <div className={styles["list"]}>
          <Cards {...props} />
        </div>
      )}
      {listProblem === undefined ? null : <p className={styles["err"]}>{listProblem}</p>}
      <div className={styles["actions"]}>
        <Button
          variant="ghost"
          small
          disabled={!mayAddMethod(methods)}
          onClick={() => {
            setMethods([...methods, newMethod(crypto.randomUUID())]);
          }}
        >
          <Plus aria-hidden="true" strokeWidth={2.4} />
          Add a payment method
        </Button>
        <Preview methods={methods} pictures={props.pictures} />
      </div>
    </div>
  );
}
