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

type DiagramProps = {
  readonly at: GroupAt;
  readonly group: WorkGroup;
  /** What the picture is: a diagram to label, or a map or plan (ticket 08). */
  readonly noun?: "diagram" | "map";
};

const NO_PICTURE = {
  diagram: "No diagram yet. Print the question numbers on it where the labels go.",
  map: "No map yet. Print a letter at each place Students choose from.",
} as const;

function Preview({
  group,
  url,
  noun,
  onRemove,
}: Readonly<{
  group: WorkGroup;
  url: string | null;
  noun: "diagram" | "map";
  onRemove: () => void;
}>): ReactNode {
  if (group.image === "") return <span className={styles["hint"]}>{NO_PICTURE[noun]}</span>;
  return (
    <figure className={styles["figure"]}>
      {url === null ? null : (
        <BrowserImage src={url} alt={`The ${noun} to label`} unoptimized {...PICTURE_SIZE} />
      )}
      <figcaption className={styles["addAnswer"]}>
        <span className={styles["hint"]}>{group.image}: what Students label.</span>
        <Button variant="ghost" small onClick={onRemove}>
          Remove the {noun}
        </Button>
      </figcaption>
    </figure>
  );
}

export function DiagramPicture({ at, group, noun = "diagram" }: Readonly<DiagramProps>): ReactNode {
  const { work, edit, files } = useForm();
  const word = work.module === "listening" ? "part" : "passage";
  const base = `${word}-${String(at.section + 1)}-${noun}`;
  return (
    <div className={styles["fields"]}>
      <UploadField
        label={`The ${noun}`}
        hint={
          noun === "map"
            ? "PNG, JPG or WebP, with a letter printed at each place to choose from."
            : "PNG, JPG or WebP, with the question numbers printed where the labels go."
        }
        accept="image/png,image/jpeg,image/webp"
        stem={freeStem(base, Object.keys(files), group.image)}
        onAdded={(image) => {
          edit((now) => changeGroupFields(now, at, { image }));
        }}
      />
      <Preview
        group={group}
        noun={noun}
        url={group.image === "" ? null : (files[group.image] ?? null)}
        onRemove={() => {
          edit((now) => changeGroupFields(now, at, { image: "" }));
        }}
      />
    </div>
  );
}
