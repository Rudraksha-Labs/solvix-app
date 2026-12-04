import type { ReactNode } from "react";

import styles from "./heading-parts.module.css";
import type { HeadingPlace } from "./headings";
import { promptIdOf } from "./question";

/**
 * Matching Headings' screen parts (ticket 22; story 94; design system 10.10 `.hlist`; prototype:
 * Reading test). The list of headings in a sunk box, a heading already used struck through with
 * the paragraph it went to (a word, not only a look: DS-4). Each paragraph chooses its heading
 * from a menu, the device's own (a sheet or wheel on a phone); a chosen heading is Solvix violet,
 * never green or red (decision 133). Below it, a way to the paragraph in the passage, and a line
 * saying when a heading moved here. All text is shown as typed (DS-23). Nothing moves (11.4).
 */

export type Heading = { readonly id: string; readonly text: string };
export type Use = ReadonlyMap<string, readonly HeadingPlace[]>;

export const CHOOSE_HEADING = "Choose a heading";
export const HEADING_LIST = "List of headings";

const upper = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/** "Show paragraph C in the passage". */
export function findWords(letter: string): string {
  return `Show paragraph ${letter} in the passage`;
}

/** "Heading iii moved here from paragraph B." */
export function movedWords(heading: string, from: string): string {
  return `Heading ${heading} moved here from ${from}.`;
}

export function HeadingList({
  headings,
  use,
}: {
  readonly headings: readonly Heading[];
  readonly use: Use;
}): ReactNode {
  return (
    <ul className={styles["list"]} aria-label={HEADING_LIST}>
      {headings.map((heading) => {
        const places = use.get(heading.id) ?? [];
        return (
          <li key={heading.id} data-used={places.length > 0 ? "" : undefined}>
            <span className={styles["text"]}>
              <b>{heading.id}</b> <span>{heading.text}</span>
            </span>
            {places.length === 0 ? null : (
              <span className={styles["tag"]}>
                {places.map((one) => upper(one.place)).join(", ")}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** A heading's line in the menu: "iii. From luxury… (used for paragraph B)" when used elsewhere. */
function optionWords(heading: Heading, number: number, use: Use): string {
  const elsewhere = (use.get(heading.id) ?? []).filter((one) => one.number !== number);
  const words = `${heading.id}. ${heading.text}`;
  if (elsewhere.length === 0) return words;
  return `${words} (used for ${elsewhere.map((one) => one.place).join(", ")})`;
}

type MenuProps = {
  readonly number: number;
  readonly headings: readonly Heading[];
  readonly chosen: string;
  readonly use: Use;
  readonly onChoose: (heading: string) => void;
};

export function HeadingMenu({ number, headings, chosen, use, onChoose }: MenuProps): ReactNode {
  return (
    <select
      className={styles["menu"]}
      aria-labelledby={promptIdOf(number)}
      value={chosen}
      data-has={chosen === "" ? undefined : ""}
      onChange={(event) => {
        onChoose(event.target.value);
      }}
    >
      <option value="">{CHOOSE_HEADING}</option>
      {headings.map((heading) => (
        <option key={heading.id} value={heading.id}>
          {optionWords(heading, number, use)}
        </option>
      ))}
    </select>
  );
}

type FindProps = { readonly letter: string; readonly onFind: (letter: string) => void };

export function FindParagraph({ letter, onFind }: FindProps): ReactNode {
  return (
    <button
      type="button"
      className={styles["find"]}
      onClick={() => {
        onFind(letter);
      }}
    >
      {findWords(letter)}
    </button>
  );
}

/** Said politely when a heading was moved here from another paragraph. */
export function MovedLine({ words }: { readonly words: string }): ReactNode {
  return (
    <p className={styles["moved"]} role="status">
      {words}
    </p>
  );
}
