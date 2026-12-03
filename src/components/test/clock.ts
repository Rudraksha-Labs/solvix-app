/**
 * The words of a running test's clock (design system 10.9). Safe in the browser. The time itself
 * always comes from the server (ADR 0004); these only say it.
 */

const SECOND = 1000;
const MINUTE = 60 * SECOND;

/** Time left as "4:59", "59:59" or "1:05:00", never below zero. */
export function clockWords(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / SECOND));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  if (hours === 0) return `${String(minutes)}:${seconds}`;
  return `${String(hours)}:${String(minutes).padStart(2, "0")}:${seconds}`;
}

export type Urgency = "five" | "one" | null;

/**
 * The timer's warning (story 73): the last minute, and the last five minutes of a test longer
 * than five minutes (a five-minute Express Mock would start in its warning otherwise).
 */
export function urgencyOf(ms: number, minutes: number): Urgency {
  if (ms <= MINUTE) return "one";
  if (ms <= 5 * MINUTE && minutes > 5) return "five";
  return null;
}

/** The words beside the time in a warning (DS-4: never colour alone). */
export const URGENCY_WORDS: Readonly<Record<Exclude<Urgency, null>, string>> = {
  five: "5 min left",
  one: "Last minute",
};
