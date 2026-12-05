import { ticketNumber, type SupportSubject } from "@/lib/forms/support";

/**
 * "Report a problem" in words (ticket 41; stories 166 to 168; prototype: the Help panel), and
 * what the page gathers by itself: what the report is about where the page decides it, and the
 * device. Pure, so it is tested without a browser.
 */

export const HELP_WORDS = {
  button: "Get help or report a problem",
  title: "Report a problem",
  about: "What is it about?",
  happened: "Tell us what happened",
  happenedHint: "What did you do, and what went wrong?",
  question: "Which question?",
  notOne: "Not one question",
  screenshot: "Attach a screenshot",
  optional: "(optional)",
  cancel: "Cancel",
  send: "Send",
  sending: "Sending…",
  close: "Close",
  seeTickets: "See my tickets",
  refused: "Check the form and send it again.",
  noScreenshot: "Attach the screenshot again.",
  failed: "It could not be sent. Check your connection and try again.",
} as const;

/** "Sent. Ticket ST-1041 is open. We will reply here and in your Notifications." (story 168) */
export function sentWords(number: number): string {
  return `Ticket ${ticketNumber(number)} is open. We will reply here and in your Notifications.`;
}

/** "Too many reports in a short time" with the wait in minutes (spec, Security). */
export function slowDownWords(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `You have sent several reports in a short time. Try again in ${String(minutes)} minute${minutes === 1 ? "" : "s"}, or add a reply to a ticket you already sent.`;
}

const RESULT = /^\/results\/[^/]+$/;
const START = /^\/tests\/[^/]+$/;

/**
 * What a report from this page is about, chosen in advance where it fits (ticket 41): a Result,
 * the Tiers and Premium Request pages, Settings, a start page; nothing elsewhere.
 */
export function subjectForPath(pathname: string): SupportSubject | null {
  if (RESULT.test(pathname)) return "result";
  if (START.test(pathname)) return "test";
  if (pathname === "/tiers" || pathname.startsWith("/tiers/")) return "premium";
  if (pathname === "/settings" || pathname.startsWith("/settings/")) return "account";
  return null;
}

const BROWSERS: readonly (readonly [RegExp, string])[] = [
  [/Edg\//, "Edge"],
  [/OPR\//, "Opera"],
  [/Firefox\//, "Firefox"],
  [/Chrome\//, "Chrome"],
  [/Safari\//, "Safari"],
];

const SYSTEMS: readonly (readonly [RegExp, string])[] = [
  [/Android/, "Android"],
  [/iPhone|iPad/, "iPhone"],
  [/Windows/, "Windows"],
  [/Mac OS/, "Mac"],
  [/Linux/, "Linux"],
];

/** The browser and system in two words ("Chrome on Android"), from the user agent. */
export function browserWords(userAgent: string): string {
  const browser = BROWSERS.find(([pattern]) => pattern.test(userAgent))?.[1] ?? "A browser";
  const system = SYSTEMS.find(([pattern]) => pattern.test(userAgent))?.[1];
  return system === undefined ? browser : `${browser} on ${system}`;
}
