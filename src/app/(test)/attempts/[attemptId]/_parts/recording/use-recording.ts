"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import type { ListeningSheet, RecordingState } from "@/modules/attempts";

import {
  recordingEngine,
  type Deck,
  type Ports,
  type RecordingEngine,
  type RecordingView,
} from "./engine";
import { makePlayers } from "./stretch";

/**
 * The recording of a Listening test as React sees it (ticket 25): the engine made once for the
 * Attempt, its players made once the page has drawn the places for its videos, and its view.
 */

/** The sound check's sample (story 97): a short chime made for Solvix, served by the site. */
export const SOUND_CHECK_SAMPLE = "/sound-check.wav";

function playSample(volume: number): void {
  const sample = new Audio(SOUND_CHECK_SAMPLE);
  sample.volume = Math.min(1, Math.max(0, volume / 100));
  void sample.play().catch(() => undefined);
}

/** The real deck: audio elements and YouTube's player, and the sample from the site. */
export const BROWSER_DECK: Deck = { parts: makePlayers, sample: playSample };

type Options = {
  readonly attemptId: string;
  readonly sheet: ListeningSheet;
  readonly initial: RecordingState;
  readonly deck: Deck;
  readonly ports: Ports;
};

export type Recording = {
  readonly view: RecordingView;
  readonly engine: RecordingEngine;
  /** The place a video part is drawn into. */
  readonly mount: (part: number) => (element: HTMLElement | null) => void;
};

export function useRecording({ ports, ...setup }: Options): Recording {
  const [engine] = useState(() => recordingEngine({ ...setup, ports }));
  const mounts = useRef<(HTMLElement | null)[]>([]);
  useEffect(() => {
    engine.setPorts(ports);
  });
  useEffect(() => engine.attach(mounts.current), [engine]);
  const view = useSyncExternalStore(engine.subscribe, engine.view, engine.view);
  const mount = useCallback(
    (part: number) => (element: HTMLElement | null) => {
      mounts.current[part] = element;
    },
    [],
  );
  return { view, engine, mount };
}
