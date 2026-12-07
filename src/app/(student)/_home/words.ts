import { bandText } from "@/lib/forms/band-tables";
import { priceWords } from "@/lib/forms/settings";

/**
 * Home's words (ticket 33; prototype: Home). Sentence case; glossary words keep their capitals
 * (DS-5). A Band Score is always called an estimate where it is shown (DS-7). Pure.
 */
export const HOME = {
  hello: "Hello",
  welcome: "Welcome",
  empty: "Your board is empty for now. One short test will fill it.",
  yourGoal: "Your goal",
  yourExam: "Your exam",
  setGoal: "Set your goal",
  pick: "Today's pick",
  open: "Open",
  onTheTimer: "on the timer",
  firstEyebrow: "Your first mock",
  firstGo: "Take my first Express Mock",
  firstNone: "Open the Tests",
  modules: "Your Modules",
  modulesBand: "Latest Band Score, an estimate",
  notTried: "Not tried yet",
  startExpress: "Start with an Express Mock",
  estimate: "estimate",
  taken: "Taken",
  speakingLine: "Record your answers and get them marked.",
  seeTiers: "See the Tiers",
  shelf: "Missions, streak and badges",
  shelfLine: "Daily missions, a streak and badges for practising come in a later release.",
} as const;

export function greetingWords(name: string, hasResults: boolean): string {
  const first = name.trim().split(/\s+/)[0] ?? name;
  return `${hasResults ? HOME.hello : HOME.welcome}, ${first}`;
}

/** The change from the band before: "Up 0.5 from last time", or the first band. */
export function changeWords(change: number | null): string {
  if (change === null) return "Your first Band Score";
  if (change > 0) return `Up ${bandText(change)} from last time`;
  if (change < 0) return `Down ${bandText(-change)} from last time`;
  return "Same as last time";
}

export function lastKindWords(kind: "express" | "module"): string {
  return kind === "express" ? "Last Express Mock" : "Last Module Mock";
}

/** The first mock's title from its real length and size: "5 minutes. 5 questions. …". */
export function firstMockTitle(minutes: number, size: string): string {
  const shown = size.charAt(0).toUpperCase() + size.slice(1);
  return `${String(minutes)} minutes. ${shown}. See where you stand.`;
}

/** What the first Express Mock gives straight away, by its Module. */
export function firstMockLine(module: string, name: string): string {
  const gives =
    module === "writing"
      ? "the Model Answer to compare with"
      : "your score and the correct answers";
  return `An Express Mock is a short ${name} test. You get ${gives} straight away.`;
}

export function fromPriceWords(price: number | null): string | null {
  return price === null ? null : `From ${priceWords(price)}`;
}

export function addsTitle(name: string): string {
  return `What ${name} adds`;
}

export function higherWords(name: string): string {
  return `And with ${name}:`;
}
