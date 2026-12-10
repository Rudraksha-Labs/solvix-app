"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/form/button";
import { BrowserImage } from "@/components/ui/browser-image";
import { changeGroupFields, type GroupAt, type WorkGroup } from "@/lib/test-form";

import { useForm } from "./form-context";
import styles from "./form.module.css";
import { UploadField } from "./upload-field";

/**
 * A Diagram Label Completion group's picture (story 81; README 7.13), uploaded and kept as a
 * Writing task's picture is: sent at once, checked by its content on the server, kept privately,
 * and shown here by a short-lived address only an Admin is given.
 */

const PICTURE_SIZE = { width: 720, height: 480 } as const;

/**
 * A file name stem no other file of the Test has yet, so two diagrams in one passage or part do
 * not take each other's place: "passage-1-diagram", then "passage-1-diagram-2".
 */
export function freeStem(base: string, taken: readonly string[], own: string): string {
  const used = (stem: string): boolean =>
    taken.some((name) => name !== own && name.startsWith(`${stem}.`));
  let place = 1;
  while (used(place === 1 ? base : `${base}-${String(place)}`)) place += 1;
  return place === 1 ? base : `${base}-${String(place)}`;
}

type DiagramProps = { readonly at: GroupAt; readonly group: WorkGroup };

function Preview({
  group,
  url,
  onRemove,
}: Readonly<{
  group: WorkGroup;
  url: string | null;
  onRemove: () => void;
}>): ReactNode {
  if (group.image === "")
    return (
      <span className={styles["hint"]}>
        No diagram yet. Print the question numbers on it where the labels go.
      </span>
    );
  return (
    <figure className={styles["figure"]}>
      {url === null ? null : (
        <BrowserImage src={url} alt="The diagram to label" unoptimized {...PICTURE_SIZE} />
      )}
      <figcaption className={styles["addAnswer"]}>
        <span className={styles["hint"]}>{group.image}: what Students label.</span>
        <Button variant="ghost" small onClick={onRemove}>
          Remove the diagram
        </Button>
      </figcaption>
    </figure>
  );
}

export function DiagramPicture({ at, group }: Readonly<DiagramProps>): ReactNode {
  const { work, edit, files } = useForm();
  const word = work.module === "listening" ? "part" : "passage";
  const base = `${word}-${String(at.section + 1)}-diagram`;
  return (
    <div className={styles["fields"]}>
      <UploadField
        label="The diagram"
        hint="PNG, JPG or WebP, with the question numbers printed where the labels go."
        accept="image/png,image/jpeg,image/webp"
        stem={freeStem(base, Object.keys(files), group.image)}
        onAdded={(image) => {
          edit((now) => changeGroupFields(now, at, { image }));
        }}
      />
      <Preview
        group={group}
        url={group.image === "" ? null : (files[group.image] ?? null)}
        onRemove={() => {
          edit((now) => changeGroupFields(now, at, { image: "" }));
        }}
      />
    </div>
  );
}
