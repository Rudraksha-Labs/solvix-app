import { CircleCheck, CircleDashed, CircleX } from "lucide-react";
import type { ReactNode } from "react";

import type { PartRecording, RecordingAddress } from "@/modules/question-bank";

import bank from "./bank.module.css";
import { CheckRecordings } from "./check-recordings";
import { RecordingPlayer, type Playable } from "./recording-player";
import styles from "./recordings.module.css";
import { partHead, partSource, partStateLine } from "./recording-words";

const ICONS = {
  plays: CircleCheck,
  broken: CircleX,
  unchecked: CircleDashed,
  missing: CircleDashed,
} as const;

/** What can be played: a kept audio file by its address, a YouTube video once it has an id. */
function playableOf(part: PartRecording, addresses: readonly RecordingAddress[]): Playable | null {
  if (part.source === "youtube")
    return part.state === "missing" ? null : { kind: "youtube", videoId: part.ref };
  const url = addresses.find((address) => address.part === part.part)?.url;
  return url === undefined ? null : { kind: "audio", url };
}

function Part({
  part,
  count,
  addresses,
}: Readonly<{ part: PartRecording; count: number; addresses: readonly RecordingAddress[] }>) {
  const Icon = ICONS[part.state];
  const playable = playableOf(part, addresses);
  const head = partHead(part, count);
  return (
    <li>
      <div className={styles["head"]}>
        <h3>{head}</h3>
        <p className={styles["state"]} data-kind={part.state}>
          <Icon aria-hidden="true" strokeWidth={2.2} />
          <span>{partStateLine(part)}</span>
        </p>
      </div>
      <p className={styles["source"]}>{partSource(part)}</p>
      {part.state === "broken" ? (
        <p className={styles["help"]}>
          Students cannot take this part until the recording plays. Use a video that works, or add
          the audio file again.
        </p>
      ) : null}
      {playable === null ? null : <RecordingPlayer playable={playable} label={head} />}
    </li>
  );
}

/**
 * A Listening Test's recordings (stories 220, 222 and 233; prototype: a Test's page, the recording
 * card): each part's audio file or YouTube video, whether it plays as last checked, a player, and
 * "Check the recordings again". Checked every morning as well.
 */
export function Recordings({
  testId,
  parts,
  addresses,
}: Readonly<{
  testId: string;
  parts: readonly PartRecording[];
  addresses: readonly RecordingAddress[];
}>): ReactNode {
  if (parts.length === 0) return null;
  return (
    <section className={bank["card"]} aria-labelledby="ts-recordings">
      <h2 id="ts-recordings">Recordings</h2>
      <ul className={styles["parts"]}>
        {parts.map((part) => (
          <Part key={part.part} part={part} count={parts.length} addresses={addresses} />
        ))}
      </ul>
      <div className={styles["foot"]}>
        <CheckRecordings testId={testId} />
        <p className={styles["help"]}>
          Every published Listening Test is also checked each morning.
        </p>
      </div>
    </section>
  );
}
