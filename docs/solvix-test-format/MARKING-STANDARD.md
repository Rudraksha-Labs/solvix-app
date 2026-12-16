# Solvix marking standard

How every answer key, explanation and Model Answer in a Solvix Test is checked before it is published (owner's request, 8 December 2026). It follows the way the real Academic IELTS exam marks answers, written in our own words. Each rule has a number; a checker names the rule it applied (for example "M7") in the review notes, so every finding can be traced.

The Standard Test Format (`README.md`) says how a Test is written; `check.py` checks its shape. This standard says whether its content is right. A Test is published only when it passes both.

## Part 1. Reading and Listening answers

### Every question

- **M1. One right answer.** Every question has exactly one right answer that the passage (or recording) supports. If two answers can be defended, the question is rewritten or removed; it is never left for the Student to guess what the writer meant.
- **M2. The evidence is in one place.** The answer is found in one part of the passage, and `source` names it: the paragraph letter in Reading, the time in the whole recording in Listening. The evidence is in the passage, never in general knowledge.
- **M3. Paraphrase, not copying.** The question says the idea in other words than the passage, as the real exam does. A question that repeats the passage's sentence word for word is rewritten.
- **M4. Order.** In gap and short-answer questions, the answers follow the order of the passage within a group. (Matching, Matching Headings and the questions about the whole passage need not.)
- **M5. Numbering.** Questions are numbered without a gap or a repeat: 1 to 40 across a Module Test, from 1 in an Express Test. A Listening Express file of several parts is numbered straight through, as its source is; Solvix numbers each part's Express Mock from 1. A "choose two" question uses two numbers.

### True / False / Not Given and Yes / No / Not Given

- **M6. TRUE / YES** when the passage says the same as the statement (for Yes/No/Not Given, the writer's view or claim agrees with it).
- **M7. FALSE / NO** when the passage says the opposite, or something that cannot be true at the same time as the statement.
- **M8. NOT GIVEN** when the passage does not say whether the statement is true; a statement that is only partly covered, or that adds a detail the passage does not give (a number, a "most", a "first", a reason), is NOT GIVEN, not FALSE.
- **M9. Yes/No/Not Given is about opinions,** True/False/Not Given about facts. The group's type matches what the statements are.

### Choosing a letter or an option

- **M10. Multiple choice.** One option is right; each wrong option is wrong for a reason found in the passage (it is not said, it says the opposite, it is true but does not answer the question, it mixes two ideas). "Choose two" has exactly two right options.
- **M11. Matching (headings, information, features, sentence endings).** Each answer is one letter or id. A letter may be used more than once only when the instruction says so. Matching Headings has more headings than paragraphs; Matching Sentence Endings has more endings than sentences.
- **M12. Matching Information** points at the one paragraph that holds the information; if two paragraphs could, the statement is made more exact.

### Typing words: gaps, short answers, labels

- **M13. Words from the passage.** When the instruction says "from the passage", every accepted answer uses the passage's own words, unchanged.
- **M14. The word limit.** An answer longer than the limit is wrong. A number written in figures counts as one word; a hyphenated word counts as one word; "a", "an" and "the" count. Every accepted answer fits the limit (`check.py` checks this).
- **M15. It fits the gap.** The completed sentence is grammatical: singular or plural, verb form and article agree with the words around the gap. Only forms that fit are accepted.
- **M16. Spelling counts.** A misspelt answer is wrong. British and American spellings of the same word are both accepted, and both are listed (`"colour", "color"`).
- **M17. Capitals do not count.** "Paris" and "paris" are both right; the marking ignores case and extra spaces.
- **M18. Optional words in brackets.** Words that may or may not be written are put in brackets: `"(the) library"`. Every other acceptable form is listed. Curly and straight apostrophes need not both be listed: marking treats them as the same (decision 190).
- **M19. Numbers and dates.** A number is accepted in figures and, where short, in words ("20", "twenty"). Dates are accepted in the usual written forms ("12 March", "March 12"). Units are accepted with or without the unit when the gap already shows it.

## Part 2. Explanations and reasons

- **E1. Quote the evidence.** `explanation` quotes the words of the passage that give the answer (in quotation marks), then says in one or two plain sentences how they match the question.
- **E2. Name the place.** The explanation's quote comes from the paragraph `source` names.
- **E3. Why not, for every wrong choice that could tempt.** `whyNot` gives, for each tempting wrong choice, the reason it is wrong, from the passage (M7, M8, M10). It never gives a reason for the right answer.
- **E4. No new facts.** An explanation never adds information that is not in the passage.
- **E5. Plain English.** Short sentences, sentence case, the glossary's words, no exam jargon a Student would not know.

## Part 3. Writing

### Prompts

- **W1. Task 1** describes a picture (chart, table, diagram, map or process) that is in the Test folder, and every figure the prompt mentions is in the picture. It asks for at least 150 words in 20 minutes.
- **W2. Task 2** gives a position, problem or question for an essay and asks for at least 250 words in 40 minutes. It is answerable without special knowledge.

### Model Answers

A Model Answer shows what a high band (8 to 9) answer looks like, judged against the four official criteria:

- **W3. Task Achievement (Task 1).** An overview of the main trends or stages; the key features picked out and compared; every figure quoted matches the picture exactly (no figure invented, none misread); no opinion.
- **W4. Task Response (Task 2).** Every part of the question answered; a clear position kept from start to end; ideas explained and supported with examples; a conclusion.
- **W5. Coherence and Cohesion.** Logical paragraphs, each with one main idea; linking words used naturally, not mechanically.
- **W6. Lexical Resource.** Precise, varied words; correct collocations; no spelling mistakes.
- **W7. Grammatical Range and Accuracy.** A mix of simple and complex sentences; no grammar or punctuation mistakes.
- **W8. Length.** At least the minimum (150 or 250 words) and not far beyond it (about 170 to 200 for Task 1, 270 to 320 for Task 2), counted as the format counts words.
- **W9. Our own words.** Written for Solvix; never copied from a book, a website or another product.

## Part 4. How a Test is checked

1. **Check one.** A checker reads the passage, then answers every question without looking at the key, then compares. Any difference is resolved against rules M1 to M19 and the key, explanation or reasons are corrected.
2. **Check two.** A second checker, who has not seen check one's notes, does the same again.
3. **Disagreement.** Where the two checks disagree, or a rule cannot be met (M1, M12), the question is rewritten or the Test goes to `to-confirm/` with the question listed for the owner.
4. **Shape.** `check.py` passes.
5. **Record.** The review notes (`docs/extracted-tests-REVIEW.md`) list what each check changed, by Test, question and rule number.
