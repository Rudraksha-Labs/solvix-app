import type {
  Deck,
  RecordingActions,
} from "@/app/(test)/attempts/[attemptId]/_parts/recording/engine";
import type {
  PartEvents,
  PartPlayer,
} from "@/app/(test)/attempts/[attemptId]/_parts/recording/players";
import type { RecordingInput } from "@/lib/forms/attempts";
import type { ListeningSheet, SheetPart, SheetRecording } from "@/modules/attempts";

/**
 * Fakes for the Listening screen's tests (ticket 25): a deck whose parts are driven by hand (a
 * browser cannot play sound in jsdom), and the server's recording actions answering a fixed
 * clock. Each records what it was asked.
 */

export type FakePart = {
  readonly events: PartEvents;
  readonly plays: number[];
  readonly volumes: number[];
  /** How many times it was paused for a checking time. */
  stops: number;
  destroyed: boolean;
  /** The recording reached this second, of this length. */
  readonly at: (seconds: number, duration: number | null) => void;
  /** The browser will not play this part without a press. */
  readonly refuse: () => void;
  /** The browser plays this part again (after a press). */
  readonly allow: () => void;
};

/** One part driven by hand: it plays from where it is asked unless it is told to refuse. */
function fakePart(events: PartEvents, parts: FakePart[]): PartPlayer {
  const place: { seconds: number; duration: number | null; refused: boolean } = {
    seconds: 0,
    duration: null,
    refused: false,
  };
  const part: FakePart = {
    events,
    plays: [],
    volumes: [],
    stops: 0,
    destroyed: false,
    at: (seconds, duration) => {
      place.seconds = seconds;
      place.duration = duration;
    },
    refuse: () => {
      place.refused = true;
    },
    allow: () => {
      place.refused = false;
    },
  };
  parts.push(part);
  return {
    play: (from) => {
      part.plays.push(from);
      return Promise.resolve(!place.refused);
    },
    position: () => place.seconds,
    duration: () => place.duration,
    setVolume: (volume) => part.volumes.push(volume),
    stop: () => {
      part.stops += 1;
    },
    destroy: () => {
      part.destroyed = true;
    },
  };
}

export function fakeDeck(): {
  readonly deck: Deck;
  readonly parts: FakePart[];
  readonly samples: number[];
} {
  const made: { parts: FakePart[]; samples: number[] } = { parts: [], samples: [] };
  const deck: Deck = {
    sample: (volume) => made.samples.push(volume),
    parts: (setups) => setups.map(({ events }) => fakePart(events, made.parts)),
  };
  return { deck, ...made };
}

type Kind = "start" | "report" | "cancel" | "release";

const UNREACHED = {
  ok: false,
  error: { code: "server_error", message: "Something went wrong." },
} as const;

type Calls = {
  readonly start: { attemptId: string }[];
  readonly report: RecordingInput[];
  readonly cancel: { attemptId: string; lost?: boolean | undefined }[];
  readonly hold: { attemptId: string; part: number }[];
  readonly release: { attemptId: string }[];
};

type Answering = { readonly failing: Set<Kind>; closing: boolean };

function actionsOver(
  clock: { readonly deadline: number; readonly now: number },
  calls: Calls,
  answering: Answering,
): RecordingActions {
  return {
    start: (input) => {
      calls.start.push({ ...input });
      if (answering.failing.delete("start")) return Promise.resolve(UNREACHED);
      return Promise.resolve({ ok: true, data: { ok: true, ...clock } });
    },
    report: (input) => {
      calls.report.push({ ...input });
      if (answering.closing)
        return Promise.resolve({ ok: true, data: { ok: false, reason: "closed" } });
      const place = { part: input.part, seconds: input.seconds };
      return Promise.resolve({ ok: true, data: { ok: true, place, ...clock } });
    },
    cancel: (input) => {
      calls.cancel.push({ ...input });
      if (answering.failing.delete("cancel")) return Promise.resolve(UNREACHED);
      return Promise.resolve({ ok: true, data: { ok: true } });
    },
    hold: (input) => {
      calls.hold.push({ ...input });
      return Promise.resolve({ ok: true, data: { ok: true, ...clock } });
    },
    release: (input) => {
      calls.release.push({ ...input });
      if (answering.failing.delete("release")) return Promise.resolve(UNREACHED);
      return Promise.resolve({ ok: true, data: { ok: true, ...clock } });
    },
  };
}

/** The server's answers: a fixed deadline and time (by default 1 second apart). */
export function fakeRecordingActions(clock = { deadline: 2000, now: 1000 }): {
  readonly actions: RecordingActions;
  readonly calls: Calls;
  readonly failNext: (kind: Kind) => void;
  readonly closeNext: () => void;
} {
  const calls: Calls = { start: [], report: [], cancel: [], hold: [], release: [] };
  const answering: Answering = { failing: new Set(), closing: false };
  return {
    actions: actionsOver(clock, calls, answering),
    calls,
    failNext: (kind) => answering.failing.add(kind),
    closeNext: () => {
      answering.closing = true;
    },
  };
}

function partOf(recording: SheetRecording, number: number): SheetPart {
  return {
    recording,
    groups: [
      {
        type: "multiple_choice",
        instruction: "Choose the correct letter, A, B or C.",
        wordLimit: null,
        text: null,
        headings: null,
        wordList: null,
        letters: null,
        lettersReusable: false,
        image: null,
        choose: 1,
        table: null,
        steps: null,
        questions: [
          {
            number: number,
            numbers: [number],
            prompt: `What does the speaker say in part ${String(number)}?`,
            options: [
              { id: "A", text: "First" },
              { id: "B", text: "Second" },
              { id: "C", text: "Third" },
            ],
            paragraph: null,
          },
        ],
      },
    ],
  };
}

/**
 * A Listening sheet of two parts, an audio file then a video, with a question in each; each part
 * a stretch of its recording (decision 204).
 */
export const LISTENING_SHEET: ListeningSheet = {
  module: "listening",
  checkSeconds: 30,
  parts: [
    partOf({ kind: "audio", url: "https://store.test/read/part-1", from: 0, to: 300 }, 1),
    partOf({ kind: "youtube", videoId: "abcdefghijk", from: 300, to: 600 }, 2),
  ],
};
