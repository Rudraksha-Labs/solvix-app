"use client";

import { CircleAlert, CircleCheck, CircleDashed } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { videoIdOf } from "@/lib/forms/question-bank";
import { changeRecording, type GroupRange, type WorkPart } from "@/lib/test-form";

import { RecordingPlayer } from "../_parts/recording-player";
import { checkLinkAction } from "../form-actions";
import { Field } from "./bits";
import { useForm } from "./form-context";
import { linkWords, type LinkState } from "./form-words";
import styles from "./form.module.css";
import { Groups } from "./passage";
import { UploadField } from "./upload-field";

/**
 * A Listening part (stories 219 and 220): where its recording is, an uploaded audio file or a
 * YouTube link as equal choices, with "Check the link" and a small player; then its question
 * groups, the answer's place written as a time.
 */

type PartProps = {
  readonly section: number;
  readonly part: WorkPart;
  readonly ranges: readonly GroupRange[];
  readonly problems: readonly string[];
};

const SOURCES = [
  ["youtube", "A YouTube link"],
  ["audio", "An audio file"],
] as const;

function Source({ section, part }: Readonly<PartProps>): ReactNode {
  const { edit } = useForm();
  return (
    <fieldset className={styles["choices"]}>
      <legend>Where the recording is</legend>
      <div className={styles["segment"]}>
        {SOURCES.map(([source, words]) => (
          <label key={source}>
            <input
              type="radio"
              name={`source-${String(section)}`}
              checked={part.recording.source === source}
              onChange={() => {
                edit((work) => changeRecording(work, section, { source }));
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
function useLink({ section, part }: Readonly<PartProps>): Link {
  const shared = useForm();
  const [typed, setTyped] = useState(
    part.recording.youtube === "" ? "" : `${WATCH}${part.recording.youtube}`,
  );
  const videoId = videoIdOf(typed);
  return {
    ...{ typed, videoId, link: linkOf(shared.links, videoId) },
    change: (text) => {
      setTyped(text);
      const youtube = (videoIdOf(text) ?? text).slice(0, 100);
      shared.edit((work) => changeRecording(work, section, { youtube }));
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

function YouTubeLink(props: Readonly<PartProps>): ReactNode {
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
        <RecordingPlayer
          playable={{ kind: "youtube", videoId }}
          label={`the recording of Part ${String(props.section + 1)}`}
        />
      )}
    </>
  );
}

function AudioFile({ section, part }: Readonly<PartProps>): ReactNode {
  const { edit, files } = useForm();
  const name = part.recording.audio;
  const url = name === "" ? null : (files[name] ?? null);
  return (
    <>
      <UploadField
        label="Audio file"
        hint="MP3 or M4A. It is kept privately with the Test."
        accept="audio/mpeg,audio/mp4,audio/x-m4a,.mp3,.m4a"
        stem={`part-${String(section + 1)}-audio`}
        onAdded={(audio) => {
          edit((work) => changeRecording(work, section, { audio }));
        }}
      />
      {url === null ? (
        <span className={styles["hint"]}>{name === "" ? "No file chosen yet." : name}</span>
      ) : (
        <RecordingPlayer
          playable={{ kind: "audio", url }}
          label={`the recording of Part ${String(section + 1)}`}
        />
      )}
    </>
  );
}

export function PartEditor(props: Readonly<PartProps>): ReactNode {
  const { section, part, ranges, problems } = props;
  return (
    <>
      <div className={styles["card"]} id={`section-${String(section)}`}>
        <h2>The recording</h2>
        <Source {...props} />
        {part.recording.source === "youtube" ? (
          <YouTubeLink {...props} />
        ) : (
          <AudioFile {...props} />
        )}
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
