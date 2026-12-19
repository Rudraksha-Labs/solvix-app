"use client";

import { CircleAlert, CircleCheck, CircleDashed } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { videoIdOf } from "@/lib/forms/question-bank";
import {
  changePartTimes,
  changeRecording,
  type GroupRange,
  type WorkPart,
  type WorkRecording,
} from "@/lib/test-form";

import { RecordingPlayer } from "../_parts/recording-player";
import { checkLinkAction } from "../form-actions";
import { Field, TextInput } from "./bits";
import { useForm } from "./form-context";
import { linkWords, type LinkState } from "./form-words";
import styles from "./form.module.css";
import { Groups } from "./passage";
import { UploadField } from "./upload-field";

/**
 * A Listening part (stories 219 and 220; decision 204): the Test's one recording, shown above
 * Part 1, an uploaded audio file or a YouTube link as equal choices, with "Check the link" and a
 * small player; then each part's times in that recording and its question groups, the answer's
 * place written as a time.
 */

type PartProps = {
  readonly section: number;
  readonly part: WorkPart;
  readonly ranges: readonly GroupRange[];
  readonly problems: readonly string[];
};

type RecordingProps = { readonly recording: WorkRecording };

const SOURCES = [
  ["youtube", "A YouTube link"],
  ["audio", "An audio file"],
] as const;

function Source({ recording }: Readonly<RecordingProps>): ReactNode {
  const { edit } = useForm();
  return (
    <fieldset className={styles["choices"]}>
      <legend>Where the recording is</legend>
      <div className={styles["segment"]}>
        {SOURCES.map(([source, words]) => (
          <label key={source}>
            <input
              type="radio"
              name="recording-source"
              checked={recording.source === source}
              onChange={() => {
                edit((work) => changeRecording(work, { source }));
              }}
            />
            {words}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function linkKind(link: LinkState): "ok" | "warn" | "off" {
  if (link.state === "plays") return "ok";
  if (link.state === "broken" || link.state === "unknown") return "warn";
  return "off";
}

function LinkResult({ link }: Readonly<{ link: LinkState }>): ReactNode {
  const kind = linkKind(link);
  const Icon = kind === "ok" ? CircleCheck : kind === "warn" ? CircleAlert : CircleDashed;
  return (
    <span className={styles["status"]} data-k={kind}>
      <Icon aria-hidden="true" />
      {linkWords(link)}
    </span>
  );
}

async function askYouTube(testId: string, videoId: string): Promise<LinkState> {
  const data = new FormData();
  data.set("testId", testId);
  data.set("videoId", videoId);
  try {
    const answer = await checkLinkAction(null, data);
    if (answer?.ok !== true || !("ok" in answer.data) || !answer.data.ok)
      return { state: "unknown" };
    const { facts } = answer.data;
    if (facts.state === "plays")
      return { state: "plays", seconds: facts.seconds, listed: facts.listed };
    return facts.state === "broken"
      ? { state: "broken", problem: facts.problem }
      : { state: "unknown" };
  } catch {
    return { state: "unknown" };
  }
}

type Link = {
  readonly typed: string;
  readonly change: (text: string) => void;
  readonly videoId: string | null;
  readonly link: LinkState;
  readonly check: () => void;
};

function linkOf(links: Readonly<Record<string, LinkState>>, videoId: string | null): LinkState {
  return (videoId === null ? undefined : links[videoId]) ?? { state: "unchecked" };
}

/** The link as typed, the video it names, and what its last check found. */
function useLink({ recording }: Readonly<RecordingProps>): Link {
  const shared = useForm();
  const [typed, setTyped] = useState(
    recording.youtube === "" ? "" : `${WATCH}${recording.youtube}`,
  );
  const videoId = videoIdOf(typed);
  return {
    ...{ typed, videoId, link: linkOf(shared.links, videoId) },
    change: (text) => {
      setTyped(text);
      const youtube = (videoIdOf(text) ?? text).slice(0, 100);
      shared.edit((work) => changeRecording(work, { youtube }));
    },
    check: () => {
      if (videoId === null) return;
      shared.setLink(videoId, { state: "checking" });
      void askYouTube(shared.testId, videoId).then((found) => {
        shared.setLink(videoId, found);
      });
    },
  };
}

const WATCH = "https://www.youtube.com/watch?v=";

function LinkInput({ typed, change, videoId, link, check }: Readonly<Link>): ReactNode {
  return (
    <Field
      label="YouTube link"
      hint="Unlisted is best. The player shows YouTube's own controls only to Admins."
    >
      {(id, hintId) => (
        <div className={styles["addAnswer"]}>
          <input
            id={id}
            className={styles["input"]}
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder={`${WATCH}…`}
            aria-describedby={hintId}
            value={typed}
            onChange={(event) => {
              change(event.target.value);
            }}
          />
          <Button
            variant="ghost"
            small
            disabled={videoId === null || link.state === "checking"}
            onClick={check}
          >
            Check the link
          </Button>
        </div>
      )}
    </Field>
  );
}

function YouTubeLink(props: Readonly<RecordingProps>): ReactNode {
  const found = useLink(props);
  const { typed, videoId, link } = found;
  return (
    <>
      <LinkInput {...found} />
      <div aria-live="polite">
        {typed.trim() !== "" && videoId === null ? (
          <span className={styles["problemLine"]}>This is not a YouTube video link.</span>
        ) : (
          <LinkResult link={link} />
        )}
      </div>
      {videoId === null ? null : (
        <RecordingPlayer playable={{ kind: "youtube", videoId }} label="the recording" />
      )}
    </>
  );
}

function AudioFile({ recording }: Readonly<RecordingProps>): ReactNode {
  const { edit, files } = useForm();
  const name = recording.audio;
  const url = name === "" ? null : (files[name] ?? null);
  return (
    <>
      <UploadField
        label="Audio file"
        hint="MP3 or M4A. It is kept privately with the Test."
        accept="audio/mpeg,audio/mp4,audio/x-m4a,.mp3,.m4a"
        stem="listening-audio"
        onAdded={(audio) => {
          edit((work) => changeRecording(work, { audio }));
        }}
      />
      {url === null ? (
        <span className={styles["hint"]}>{name === "" ? "No file chosen yet." : name}</span>
      ) : (
        <RecordingPlayer playable={{ kind: "audio", url }} label="the recording" />
      )}
    </>
  );
}

/** The Test's one recording (decision 204): every part plays a stretch of it. */
export function RecordingEditor({ recording }: Readonly<RecordingProps>): ReactNode {
  return (
    <div className={styles["card"]} id="recording">
      <h2>The recording</h2>
      <span className={styles["hint"]}>
        One recording for the whole Test. Upload it once, whole: each part gives its times in it.
      </span>
      <Source recording={recording} />
      {recording.source === "youtube" ? (
        <YouTubeLink recording={recording} />
      ) : (
        <AudioFile recording={recording} />
      )}
    </div>
  );
}

const TIME_HINT = "In the whole recording, like 6:30 or 1:02:05.";

function PartTimes({ section, part }: Readonly<PartProps>): ReactNode {
  const { edit } = useForm();
  return (
    <div className={styles["fields"]} data-two="true">
      <TextInput
        label="Starts at"
        hint={TIME_HINT}
        maxLength={8}
        placeholder="0:00"
        value={part.from}
        onText={(from) => {
          edit((work) => changePartTimes(work, section, { from }));
        }}
      />
      <TextInput
        label="Ends at"
        hint={TIME_HINT}
        maxLength={8}
        placeholder="6:30"
        value={part.to}
        onText={(to) => {
          edit((work) => changePartTimes(work, section, { to }));
        }}
      />
    </div>
  );
}

export function PartEditor(props: Readonly<PartProps & { recording: WorkRecording }>): ReactNode {
  const { section, part, ranges, problems, recording } = props;
  return (
    <>
      {section === 0 ? <RecordingEditor recording={recording} /> : null}
      <div className={styles["card"]} id={`section-${String(section)}`}>
        <h2>Times in the recording</h2>
        <PartTimes {...props} />
      </div>
      <Groups
        section={section}
        groups={part.groups}
        ranges={ranges}
        paragraphs={0}
        problems={problems}
      />
    </>
  );
}
