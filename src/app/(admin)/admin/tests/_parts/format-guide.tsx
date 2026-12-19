import type { ReactNode } from "react";

import styles from "./bank.module.css";

/**
 * The Standard Test Format in short (story 232), from `docs/solvix-test-format/README.md` and
 * `HOW-TO-PREPARE.md`. The downloaded folder holds the full reference; where they differ, it is
 * right.
 */

const KINDS = [
  [
    "Reading",
    "One short passage, a few questions, 5 to 15 minutes",
    "Three passages, 40 questions, 60 minutes",
  ],
  [
    "Listening",
    "One part of a recording, about 10 questions; 30 seconds to check after it",
    "Four parts, 40 questions; 30 seconds to check after each part",
  ],
  ["Writing", "One short task, about 10 minutes", "Task 1 and Task 2, 60 minutes"],
  ["Speaking", "One part, a few questions", "Parts 1, 2 and 3"],
] as const;

const SAFETY = [
  ["Files accepted", "test.json, PNG, JPG and WebP pictures, MP3 and M4A recordings; nothing else"],
  ["Real file type", "Each file is checked by its contents, not its name"],
  ["test.json", "2 MB at most, saved as UTF-8 text"],
  ["A picture", "2 MB at most; Solvix saves its own copy"],
  ["A recording", "10 MB at most, and it must play as audio"],
  ["The zip", "10 MB, 300 files and 10 MB unpacked at most"],
  [
    "Paths in a zip",
    "Plain folders and names only; ../, a path from the root or a link refuses the whole zip",
  ],
  ["Text", "Shown exactly as typed, never as HTML"],
] as const;

/** The Listening form (decision 204; README sections 6 and 11). */
const LISTENING = [
  "One recording for the whole Test: a YouTube video id, or an MP3 or M4A file. The video is never cut: each part plays its own stretch of it.",
  "Each part has its own from and to, written m:ss or h:mm:ss. The Test's length comes from these times; a Listening file has no minutes.",
  "Express and Module files have the same shape; kind decides. An Express file has 1 to 4 parts, and each part becomes its own Express Mock, “ABC (Part 1)” to “ABC (Part 4)”. Write the title once, with no part.",
  "One video is used by Express Mocks or by Module Mocks, never both, and two Express Mocks never share a stretch of it. Name the video and its playlist so this is clear.",
  "A file in the old form, with a recording for each part or with minutes, is refused: give one recording and each part's from and to instead.",
] as const;

const STEPS = [
  "Copy the template folder for the kind of Test, and name it in small letters with hyphens, starting with the Module and kind: reading-module-academic-reading-2.",
  "Open test.json in a plain text editor (not Word, which breaks the quotes) and fill in the title and the content, replacing every capital-letter placeholder.",
  "Number the questions 1, 2, 3… through the whole Test, as in the source. A “choose TWO” question uses two numbers.",
  "List every answer that should be marked right, each spelling and wording. Gap questions need a word limit matching the instruction.",
  "Put the pictures and recordings in the same folder, with exactly the names written in test.json. Never paste one into the JSON or give a web link.",
  "Run the checker (python3 check.py my-tests/) and fix everything it lists as a PROBLEM.",
  "Zip the folders and import the zip here.",
] as const;

function Table({
  caption,
  heads,
  rows,
}: Readonly<{
  caption: string;
  heads: readonly string[];
  rows: readonly (readonly string[])[];
}>): ReactNode {
  return (
    <div className={styles["list"]}>
      <table className={styles["table"]}>
        <caption className={styles["hidden"]}>{caption}</caption>
        <thead>
          <tr>
            {heads.map((head) => (
              <th key={head} scope="col">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([first, ...rest]) => (
            <tr key={first}>
              <th scope="row">{first}</th>
              {rest.map((cell, index) => (
                <td key={`${String(index)}-${cell}`} data-label={heads[index + 1]}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Intro(): ReactNode {
  return (
    <section className={styles["prose"]} aria-labelledby="fm-what">
      <h2 id="fm-what">What a Test is as files</h2>
      <p>
        One folder for each Test, holding a file named exactly test.json and the pictures and
        recordings it names. The JSON never contains a picture or a recording: it names the file,
        which sits in the same folder. Folder and file names use small letters, digits, hyphens and
        dots only.
      </p>
      <p>
        Zip one Test folder, or a folder holding many, and import the zip. Each Test is checked on
        its own: one refused Test does not stop the others. Every Test arrives as a Draft that
        Students cannot see.
      </p>
    </section>
  );
}

function Publishing(): ReactNode {
  return (
    <section className={styles["prose"]} aria-labelledby="fm-publish">
      <h2 id="fm-publish">When a Test can be published</h2>
      <p>
        When it has the parts, questions and times its kind needs, every file it names has been
        added, and Solvix can already show everything it uses. Speaking comes in Release 2, and
        Matching Sentence Endings in Release 3. Everything can be imported now: a Test waits as a
        Draft until its Release.
      </p>
      <p>
        Use only material Solvix has the right to use in a paid product: nothing copied from
        published IELTS books, the British Council, IDP, Cambridge or other websites.
      </p>
    </section>
  );
}

export function FormatGuide(): ReactNode {
  return (
    <>
      <Intro />
      <section className={styles["prose"]} aria-labelledby="fm-kinds">
        <h2 id="fm-kinds">Eight kinds of Test</h2>
        <Table
          caption="The kinds of Test"
          heads={["Module", "Express Mock", "Module Mock"]}
          rows={KINDS}
        />
      </section>
      <section className={styles["prose"]} aria-labelledby="fm-listening">
        <h2 id="fm-listening">Listening: one recording</h2>
        <ul className={styles["plain"]}>
          {LISTENING.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
      <section className={styles["prose"]} aria-labelledby="fm-steps">
        <h2 id="fm-steps">Preparing a Test, step by step</h2>
        <ol className={styles["plain"]}>
          {STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
      <section className={styles["prose"]} aria-labelledby="fm-safety">
        <h2 id="fm-safety">What an import accepts</h2>
        <Table caption="What an import accepts" heads={["Rule", "Limit"]} rows={SAFETY} />
      </section>
      <Publishing />
    </>
  );
}
