"use client";

import { ArrowLeft, CircleAlert, CircleCheck, Eye, EyeOff, List, Upload } from "lucide-react";
import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";

import { ModuleMark } from "@/components/brand/module-mark";
import { Button } from "@/components/form/button";
import { workCount } from "@/lib/test-form";
import type { TestState } from "@/modules/question-bank";
import { Fill } from "@/components/ui/fill";

import { KIND_WORDS, MODULE_WORDS } from "../_parts/words";
import { useForm } from "./form-context";
import { kindWords, plural, savedWords, type SaveStatus } from "./form-words";
import styles from "./form.module.css";

/**
 * The form's bar (story 216): the way back, the Test's title, Module and Test Kind, the saved
 * sign, the count against the rule with its meter, and what is still to fix; then Preview and
 * Publish or Hide, which on a phone sit in a footer with the Outline button.
 */

export type BarActions = {
  readonly state: TestState;
  readonly busy: boolean;
  readonly onOutline: () => void;
  readonly onPreview: () => void;
  readonly onPublish: () => void;
  readonly onHide: () => void;
};

export function Actions(props: Readonly<BarActions & { phone: boolean }>): ReactNode {
  const { busy } = props;
  const published = props.state === "published";
  return (
    <>
      {props.phone ? (
        <Button
          variant="ghost"
          small
          className={styles["outlineButton"]}
          onClick={props.onOutline}
          aria-haspopup="dialog"
        >
          <List aria-hidden="true" />
          Outline
        </Button>
      ) : null}
      <Button variant="ghost" small disabled={busy} onClick={props.onPreview}>
        <Eye aria-hidden="true" />
        Preview
      </Button>
      <Button
        variant={published ? "ghost" : "ink"}
        small
        disabled={busy}
        onClick={published ? props.onHide : props.onPublish}
      >
        {published ? <EyeOff aria-hidden="true" /> : <Upload aria-hidden="true" />}
        {published ? "Hide" : "Publish"}
      </Button>
    </>
  );
}

function Count(): ReactNode {
  const { work } = useForm();
  const count = workCount(work);
  return (
    <span className={styles["count"]}>
      <b>{count.words}</b>
      {count.share === null ? null : (
        <span className={styles["meter"]} role="img" aria-label={count.words}>
          <Fill share={count.share} />
        </span>
      )}
    </span>
  );
}

type MetaProps = {
  readonly status: SaveStatus;
  readonly state: TestState;
  readonly problems: number;
  readonly onProblems: () => void;
};

function Meta({ status, state, problems, onProblems }: Readonly<MetaProps>): ReactNode {
  return (
    <div className={styles["meta"]}>
      <span className={styles["saved"]} data-status={status} role="status">
        {status === "saved" ? <CircleCheck aria-hidden="true" /> : null}
        {savedWords(status, state)}
      </span>
      <Count />
      {problems > 0 ? (
        <button type="button" className={styles["probs"]} onClick={onProblems}>
          <CircleAlert aria-hidden="true" />
          {plural(problems, "thing")} to fix
        </button>
      ) : (
        <span className={styles["ready"]}>
          <CircleCheck aria-hidden="true" />
          Nothing missing
        </span>
      )}
    </div>
  );
}

export function Bar(
  props: Readonly<
    BarActions & {
      status: SaveStatus;
      problems: number;
      onProblems: () => void;
      onBack: (event: MouseEvent<HTMLAnchorElement>) => void;
    }
  >,
): ReactNode {
  const { work } = useForm();
  return (
    <div className={styles["bar"]} data-form-bar="">
      <Link href="/admin/tests" className={styles["back"]} onClick={props.onBack}>
        <ArrowLeft aria-hidden="true" width={16} height={16} /> Question Bank
      </Link>
      <div className={styles["barRow"]}>
        <ModuleMark module={work.module} size="large" />
        <div className={styles["barTitle"]}>
          <h1>{work.title.trim() === "" ? "Untitled Test" : work.title}</h1>
          <p className={styles["small"]}>
            {MODULE_WORDS[work.module]} · {kindWords(work, KIND_WORDS)}
          </p>
        </div>
        <div className={styles["acts"]}>
          <Actions {...props} phone={false} />
        </div>
      </div>
      <Meta
        status={props.status}
        state={props.state}
        problems={props.problems}
        onProblems={props.onProblems}
      />
    </div>
  );
}
