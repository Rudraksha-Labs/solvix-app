"use client";

import { createContext, use } from "react";

import { LEAVE } from "./words";

/**
 * Where a running test goes when it ends (ticket 29, story 225). A Student's Attempt leaves for
 * Home and, once submitted, opens its Result. An Admin's preview of a Test runs the same screens:
 * "Leave test" goes back to the Test's form, the leave dialog says nothing is kept, and the Result
 * is shown in place.
 */
export type FrameEnding = {
  readonly leaveTo: string;
  /** What the leave dialog says of the answers given so far. */
  readonly leaveNote: string;
  /** Shows what comes after Submit in place of opening the Attempt's Result; left out for a Student. */
  readonly onFinished?: (() => void) | undefined;
};

export const STUDENT_ENDING: FrameEnding = { leaveTo: "/", leaveNote: LEAVE.saved };

export const EndingContext = createContext<FrameEnding>(STUDENT_ENDING);

export function useEnding(): FrameEnding {
  return use(EndingContext);
}
