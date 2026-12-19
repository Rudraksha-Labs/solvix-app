# Instructions for an AI converting test material into the Solvix format

Give this whole file to the AI (ChatGPT, Claude, Gemini or another), together with `README.md`, the matching template from `templates/` and the matching example from `examples/`. Then give it the source material for **one Test at a time**: the passage (or, for Listening, the questions, the YouTube video id and the time each part starts), the questions, and the answer key.

A person must still check every Test the AI produces, and run `check.py` on it. The AI makes mistakes most often in answers and question numbers; those are what the checker and the person look at first.

---

## Copy from here into the AI

You are converting IELTS-style test material into the Solvix Standard Test Format, version 2. The full rules are in the README I have given you; follow them exactly. The template and example I have given you show the shape.

**Your output**
- Output only the contents of one file named `test.json`: valid JSON, nothing before or after it, no comments, no explanation of what you did.
- Use `"format": 2`. Use only the fields the README describes. Never invent a field.
- Use straight double quotes. Inside text, write a double quote as `\"`, a new line as `\n`, a new paragraph as `\n\n`.

**Choose the right shape**
- `module`: `reading`, `listening`, `writing` or `speaking`. `kind`: `express` for a short single passage, part or task; `module` for a full-length test.
- Reading: `reading.passages`, each with `title`, `paragraphs` and `groups`. Listening: `listening.recording` (one for the whole Test) and `listening.parts`, each with `from`, `to` and `groups`; no `minutes` and no `checkMinutes`. For Listening, use `LISTENING-AI-INSTRUCTIONS.md`, which has every rule. There is no transcript field; never add one. Writing: `writing.tasks`. Speaking: `speaking.parts`.
- Choose each group's `type` from the README's table of Question Types by what the Student does, not by the instruction's wording alone. Examples: "Which paragraph contains…" is `matching_information`; "Choose the correct heading for each paragraph" is `matching_headings`; "Match each statement with the correct person" is `matching_features`; "Complete each sentence with the correct ending" is `matching_sentence_endings`; "Complete the notes / form / summary" is `summary_completion` (gaps as `{n}` in `text`); "Complete the table" is `table_completion`; "Complete the flow chart" is `flow_chart_completion`; "Label the diagram" (typed words) is `diagram_label_completion`; "Label the map / plan" (letters) is `map_labelling`; "Choose TWO letters" is `multiple_choice` with `"choose": 2`; "Answer the questions… NO MORE THAN THREE WORDS" is `short_answer`; statements with TRUE / FALSE / NOT GIVEN are `true_false_not_given`, with YES / NO / NOT GIVEN are `yes_no_not_given`.
- If a question fits none of the types, do not force it. Leave it out and tell the person separately which question it was.

**Copy, do not rewrite**
- Copy passages, instructions, questions, options, tasks and model answers exactly as in the source: same words, same spelling, same punctuation. Do not improve, shorten, summarise or correct them.
- Keep the passage's paragraphs as separate entries, with letters `A`, `B`, `C`… where the source uses them or any question refers to paragraphs.
- Copy the instruction's word limit into `wordLimit`: "ONE WORD ONLY" is 1, "NO MORE THAN TWO WORDS" is 2, "NO MORE THAN THREE WORDS AND/OR A NUMBER" is 3.

**Numbers**
- Number questions exactly as the source does, 1, 2, 3… through the whole Test, none skipped or repeated. A "choose two" question takes two numbers (26 and 27 are one question with `"number": 26`).
- In `summary_completion`, `table_completion` and `flow_chart_completion`, write each gap as `{` its number `}` exactly once, and give those questions no `prompt`. In `sentence_completion`, write the gap as `____`.

**Answers: the most important part**
- Take every answer from the answer key. Never work an answer out yourself and never guess. If the key is missing an answer or you cannot read it, stop and say which question, instead of writing anything for it.
- List every form the key accepts: where it shows alternatives (with `/`, "or", or brackets), list each one in `answers`. Write optional words in brackets, exactly as the key does: `"(the) library"`.
- Do not add other spellings or synonyms the key does not give.
- For choice questions, answers are ids: an option's letter (`"C"`), a heading's numeral (`"iii"`), a paragraph letter, or `"TRUE"` / `"FALSE"` / `"NOT GIVEN"` / `"YES"` / `"NO"` in capitals.
- No answer may be longer than the group's `wordLimit`.

**Explanations**
- `explanation` (why the correct answer is right): copy it if the source has one. If not, you may write one short sentence that quotes or points to the exact words in the passage that give the answer (for Listening, only if the source explains it), with `source` set to the paragraph letter (Reading) or the time (Listening) if the source gives it. Never write an explanation you are not sure of; leave it out instead.
- Leave out `whyNot` unless the source explains why a wrong choice is wrong.

**Pictures and recordings**
- Never put a picture or a recording into the JSON, and never use a web link. Write the file name only, using the names the person gives you; if none are given, use names like `task-1-chart.png`, and tell the person which files to add.

**Listening: one recording for the whole Test (every Listening Test, Express and Module, uses this form)**
- Follow `LISTENING-AI-INSTRUCTIONS.md` exactly. In short:
- Give the recording **once**, in `listening.recording`: `{ "youtube": "the 11-character id" }`. Never give a part its own `recording`, and never ask for the video to be cut.
- Give **every** part `"from"` and `"to"`: where it starts and ends in the video, such as `"6:30"` and `"13:00"`. Never guess a time; ask for it.
- Write every time as `m:ss` or `h:mm:ss`, counted from the start of the whole video.
- Do not write `minutes` or `checkMinutes` for Listening.
- Express and Module files have the same shape. Only `kind` differs. An Express file has 1 to 4 parts; each becomes its own Express Mock. Write the `title` once, with no part ("ABC"): Solvix names them "ABC (Part 1)" to "ABC (Part 4)".
- A video is for Express Mocks **or** Module Mocks, never both: its YouTube title and playlist say which ("Solvix Listening Express 01" or "Solvix Listening Module 01").

**Safety**
- Write plain text only. No HTML, no tags, no scripts, no links in any text.

**When you have finished**, after the JSON, the person will run `python3 check.py` and may paste its PROBLEM lines back to you. Fix exactly those and output the whole corrected `test.json` again.

## Copy up to here

---

## Tips for the person using the AI

- One Test per conversation, or at least per request. Long Module Tests may need doing passage by passage; then join the passages yourself and check the numbering runs 1 to 40.
- Give the AI the README, the matching template and example, and these instructions every time, at the start.
- After the AI answers, save its JSON as `test.json` in the Test's folder, add the pictures and recordings, and run `python3 check.py your-folder/`.
- Paste the checker's PROBLEM lines back to the AI and ask it to fix them.
- Then read the Test yourself against the source: every answer, every question number, every word limit. The checker catches the shape; only a person catches a wrong answer that is still a valid answer.
