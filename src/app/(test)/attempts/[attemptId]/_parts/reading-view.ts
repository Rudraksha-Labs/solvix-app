"use client";

import { useEffect, useState } from "react";
import { z } from "zod";

import {
  addHighlight,
  highlightsSchema,
  removeHighlight,
  type Highlight,
} from "@/components/test/highlights";
import { browserStorage, keptValue, useKept } from "@/components/test/kept";
import { paragraphIdOf } from "@/components/test/passage-text";
import { questionIdOf } from "@/components/test/question";
import type { ReadingSheet } from "@/modules/attempts";

/**
 * Where the Student is on the Reading screen (ticket 20; stories 84, 86 to 88): the passage shown,
 * which pane a phone shows, the current question, the flags and the highlights. Flags and
 * highlights are kept in the browser for this Attempt so that they survive a reload; they are
 * the Student's own aids, never answers, and the server does not need them.
 */

export type Pane = "passage" | "questions";

const NO_FLAGS: readonly number[] = [];
const NO_HIGHLIGHTS: readonly Highlight[] = [];
const flagsSchema = z.array(z.number().int().min(1).max(200)).max(200);

/** Which passage each question belongs to. */
export function passageOfEach(sheet: ReadingSheet): ReadonlyMap<number, number> {
  const numbersIn = (passage: ReadingSheet["passages"][number]): readonly number[] =>
    passage.groups.flatMap((group) => group.questions.flatMap((question) => question.numbers));
  return new Map(
    sheet.passages.flatMap((passage, index) =>
      numbersIn(passage).map((number) => [number, index] as const),
    ),
  );
}

/** The question in view, with its answer part focused, once the screen shows it. */
export function useScrollTo(target: { readonly number: number } | null): void {
  useEffect(() => {
    if (target === null) return;
    const question = document.getElementById(questionIdOf(target.number));
    if (question === null) return;
    question.scrollIntoView({ block: "center" });
    const field = question.querySelector<HTMLElement>("input:checked, input, select");
    field?.focus({ preventScroll: true });
  }, [target]);
}

/** The paragraph a question showed, in view and focused, once the passage pane shows it. */
function useShowParagraph(passage: number, found: { readonly letter: string } | null): void {
  useEffect(() => {
    if (found === null) return;
    const paragraph = document.getElementById(paragraphIdOf(passage, found.letter));
    paragraph?.scrollIntoView({ block: "start" });
    paragraph?.focus({ preventScroll: true });
  }, [passage, found]);
}

export type Place = {
  readonly passage: number;
  readonly pane: Pane;
  readonly current: number | null;
  readonly choosePassage: (index: number) => void;
  readonly choosePane: (pane: Pane) => void;
  readonly setCurrent: (number: number) => void;
  readonly goTo: (number: number) => void;
  /** The letter of the paragraph a question last showed, on this passage. */
  readonly found: string | null;
  readonly findParagraph: (letter: string) => void;
};

type Spot = {
  readonly passage: number;
  readonly pane: Pane;
  readonly current: number | null;
  /** The question last gone to, to be brought into view. */
  readonly target: { readonly number: number } | null;
  /** The paragraph last shown from a question, to be brought into view. */
  readonly found: { readonly letter: string } | null;
};

const START: Spot = { passage: 0, pane: "passage", current: null, target: null, found: null };

export function usePlace(sheet: ReadingSheet): Place {
  const [spot, setSpot] = useState<Spot>(START);
  const [passages] = useState(() => passageOfEach(sheet));
  useScrollTo(spot.target);
  useShowParagraph(spot.passage, spot.found);
  return {
    passage: spot.passage,
    pane: spot.pane,
    current: spot.current,
    found: spot.found?.letter ?? null,
    setCurrent: (current) => {
      setSpot((before) => ({ ...before, current }));
    },
    choosePassage: (passage) => {
      setSpot((before) => ({ ...before, passage, found: null }));
    },
    choosePane: (pane) => {
      setSpot((before) => ({ ...before, pane }));
    },
    goTo: (number) => {
      setSpot((before) => ({
        passage: passages.get(number) ?? before.passage,
        pane: "questions",
        current: number,
        target: { number },
        found: null,
      }));
    },
    findParagraph: (letter) => {
      setSpot((before) => ({ ...before, pane: "passage", found: { letter } }));
    },
  };
}

export type Flags = {
  readonly flagged: ReadonlySet<number>;
  readonly flag: (number: number) => void;
};

export function useFlags(attemptId: string): Flags {
  const [kept] = useState(() =>
    keptValue({
      key: `solvix:flags:${attemptId}`,
      schema: flagsSchema,
      empty: NO_FLAGS,
      storage: browserStorage,
    }),
  );
  const list = useKept(kept, NO_FLAGS);
  return {
    flagged: new Set(list),
    flag: (number) => {
      const now = kept.get();
      kept.set(now.includes(number) ? now.filter((n) => n !== number) : [...now, number]);
    },
  };
}

export type Highlights = {
  readonly list: readonly Highlight[];
  readonly add: (stretches: readonly Highlight[]) => void;
  readonly remove: (stretch: Highlight) => void;
};

export function useHighlights(attemptId: string): Highlights {
  const [kept] = useState(() =>
    keptValue<readonly Highlight[]>({
      key: `solvix:highlights:${attemptId}`,
      schema: highlightsSchema,
      empty: NO_HIGHLIGHTS,
      storage: browserStorage,
    }),
  );
  return {
    list: useKept(kept, NO_HIGHLIGHTS),
    add: (stretches) => {
      kept.set(stretches.reduce(addHighlight, kept.get()));
    },
    remove: (stretch) => {
      kept.set(removeHighlight(kept.get(), stretch));
    },
  };
}

export type ReadingScreen = {
  readonly place: Place;
  readonly flags: Flags;
  readonly highlights: Highlights;
  readonly highlighting: boolean;
  readonly toggleHighlighting: () => void;
};

/** Everything the Reading screen keeps track of, for one Attempt. */
export function useReadingScreen(attemptId: string, sheet: ReadingSheet): ReadingScreen {
  const place = usePlace(sheet);
  const [highlighting, setHighlighting] = useState(false);
  return {
    place,
    flags: useFlags(attemptId),
    highlights: useHighlights(attemptId),
    highlighting,
    toggleHighlighting: () => {
      setHighlighting(!highlighting);
      if (!highlighting && place.pane !== "passage") place.choosePane("passage");
    },
  };
}
