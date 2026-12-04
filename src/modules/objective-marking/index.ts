/**
 * The Objective marking module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Marking Reading and Listening by fixed rules; band conversion.
 *
 * Interface, in words: Pure functions: answers and a Test Version in, marks, word-limit reasons
 * and a Band Score out. Built (tickets 19 and 21): whether an answer matches the accepted
 * answers, one answer marked with its word limit, and every question of a Test marked right or
 * wrong with the reason where it is over the word limit. Ticket 23: the Band Score from a band
 * table.
 *
 * It has no tables.
 */
export { answerMatches, markAnswer, markAnswers, markGroups, normalisedAnswer } from "./answers";
export type { Mark, MarkedInGroup, MarkedQuestion, WrongReason } from "./answers";
export { bandFor } from "./band";
