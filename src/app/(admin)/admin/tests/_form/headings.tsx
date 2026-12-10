"use client";

import { Plus } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/form/button";
import {
  addHeading,
  changeHeading,
  removeHeading,
  romanAt,
  type GroupAt,
  type WorkGroup,
} from "@/lib/test-form";

import { IconButton } from "./bits";
import { useForm } from "./form-context";
import { plural } from "./form-words";
import styles from "./form.module.css";

/**
 * A Matching Headings group's list of headings (story 217; README 7.4), numbered i, ii, iii, with
 * more headings than paragraphs to match, as the exam has them.
 */

function HeadingRow({
  at,
  index,
  text,
  count,
}: Readonly<{ at: GroupAt; index: number; text: string; count: number }>): ReactNode {
  const { edit } = useForm();
  return (
    <div className={styles["row"]}>
      <b className={styles["letter"]} aria-hidden="true">
        {romanAt(index)}
      </b>
      <input
        className={styles["input"]}
        aria-label={`Heading ${romanAt(index)}`}
        autoComplete="off"
        value={text}
        onChange={(event) => {
          const typed = event.target.value;
          edit((now) => changeHeading(now, at, index, typed));
        }}
      />
      <IconButton
        icon="cross"
        label={`Remove heading ${romanAt(index)}`}
        danger
        disabled={count <= 2}
        onClick={() => {
          edit((now) => removeHeading(now, at, index));
        }}
      />
    </div>
  );
}

export function Headings({ at, group }: Readonly<{ at: GroupAt; group: WorkGroup }>): ReactNode {
  const { edit } = useForm();
  const extra = group.headings.length - group.questions.length;
  return (
    <fieldset className={styles["choices"]}>
      <legend>List of headings</legend>
      {group.headings.map((heading, index) => (
        <HeadingRow
          key={romanAt(index)}
          at={at}
          index={index}
          text={heading}
          count={group.headings.length}
        />
      ))}
      <Button
        variant="ghost"
        small
        className={styles["add"]}
        onClick={() => {
          edit((now) => addHeading(now, at));
        }}
      >
        <Plus aria-hidden="true" />
        Add a heading
      </Button>
      <span className={extra > 0 ? styles["hint"] : styles["warn"]}>
        {plural(group.headings.length, "heading")} for {plural(group.questions.length, "paragraph")}
        .{" "}
        {extra > 0
          ? "The extra ones are as the exam has them."
          : "Give more headings than paragraphs."}
      </span>
    </fieldset>
  );
}
