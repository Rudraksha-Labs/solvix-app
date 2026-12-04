"use client";

import { Play } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/form/button";

import styles from "./recordings.module.css";

export type Playable =
  | { readonly kind: "audio"; readonly url: string }
  | { readonly kind: "youtube"; readonly videoId: string };

const YOUTUBE_EMBED = "https://www.youtube-nocookie.com/embed/";

/** The player's address: YouTube's own controls, no related videos from other channels. */
export function youtubeAddress(videoId: string): string {
  return `${YOUTUBE_EMBED}${encodeURIComponent(videoId)}?rel=0&modestbranding=1`;
}

/**
 * An Admin playing a recording from the Test's page (story 220): nothing is fetched until they
 * press Play; then the audio file with its own controls, or YouTube's player with its controls
 * (an Admin may pause and seek; only a Student's test locks them, ADR 0005).
 */
export function RecordingPlayer({
  playable,
  label,
}: Readonly<{ playable: Playable; label: string }>): ReactNode {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <div className={styles["player"]}>
        <Button
          variant="ghost"
          small
          onClick={() => {
            setOpen(true);
          }}
          aria-label={`Play ${label}`}
        >
          <Play aria-hidden="true" />
          Play
        </Button>
      </div>
    );
  return (
    <div className={styles["player"]}>
      {playable.kind === "audio" ? (
        <audio controls autoPlay preload="none" src={playable.url} aria-label={label} />
      ) : (
        <iframe
          className={styles["video"]}
          src={youtubeAddress(playable.videoId)}
          title={label}
          allow="autoplay; encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      )}
    </div>
  );
}
