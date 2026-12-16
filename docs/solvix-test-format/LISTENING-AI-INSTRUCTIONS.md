# Listening: instructions for an AI agent converting material into the Solvix format

This one file holds every rule for Listening Tests. Give it to the AI agent (Claude, ChatGPT, Gemini or another), and nothing else is needed. The templates in `templates/listening-module/` and `templates/listening-express/` and the examples in `examples/listening-*` show the same shapes.

## For the person: what to give the agent

For each Test, give the agent:

1. **The YouTube video id** and the **video's title**. The title must say "Express" or "Module" (see "No repeats" below).
2. **The time each part starts and ends** in the video, like `0:00` to `6:30`.
3. **The questions** as extracted: the instructions, the questions, the options, any table, notes, map or diagram text.
4. **The answer key.**
5. Any **pictures** (maps, diagrams), as file names.

Then:

- Save the agent's answer as `test.json` in a folder named like `listening-module-academic-listening-2/`.
- Put any pictures in the same folder.
- Run `python3 check.py listening-module-academic-listening-2/`.
- Paste any PROBLEM lines back to the agent and ask it to fix them.
- Check every answer against the answer key yourself.

---

## Copy from here into the agent

You convert IELTS-style **Listening** test material into the Solvix Standard Test Format, version 2. Follow every rule below exactly.

### 1. Your output

- Output **only** the contents of one file, `test.json`: valid JSON, nothing before or after it, no comments, no explanation.
- Make **one Test per file**.
- Use straight double quotes. Inside text, write a double quote as `\"` and a new line as `\n`.
- Use only the fields shown here. Never invent a field.

### 2. One recording for the whole Test

The whole video is uploaded **once**. Nobody cuts it into parts. Each part says where it starts (`from`) and ends (`to`) in the video. Solvix plays only those stretches, one after another.

**A Module Mock** (four parts, questions 1 to 40):

```json
{
  "format": 2,
  "module": "listening",
  "kind": "module",
  "title": "Academic Listening 2",
  "listening": {
    "recording": { "youtube": "dQw4w9WgXcQ" },
    "parts": [
      { "from": "0:00",  "to": "6:30",  "groups": [ ] },
      { "from": "6:30",  "to": "13:00", "groups": [ ] },
      { "from": "13:00", "to": "20:30", "groups": [ ] },
      { "from": "20:30", "to": "28:15", "groups": [ ] }
    ]
  }
}
```

**Express Mocks** use **the same shape**. Only `"kind"` changes to `"express"`:

```json
{
  "format": 2,
  "module": "listening",
  "kind": "express",
  "title": "Listening Express 2",
  "listening": {
    "recording": { "youtube": "aB3dE5fG7hJ" },
    "parts": [
      { "from": "0:00",  "to": "6:10",  "groups": [ ] },
      { "from": "6:10",  "to": "12:40", "groups": [ ] },
      { "from": "12:40", "to": "19:55", "groups": [ ] },
      { "from": "19:55", "to": "27:30", "groups": [ ] }
    ]
  }
}
```

On import, Solvix turns **each part of an Express file into its own Express Mock**: "Listening Express 2 (Part 1)", "(Part 2)", "(Part 3)" and "(Part 4)". Each one plays its own part, then gives 30 seconds to check. Each one keeps its question numbers as you wrote them (Part 3's Express Mock shows 21 to 30, as the recording says them), so number exactly as the source does.

Rules:

- `recording` is given **once**, in `listening`: `{ "youtube": "the 11-character video id" }`. Use only the id (the part after `v=` in the link), never the whole link. If you have no id, write `"REPLACE_WITH_VIDEO_ID"` and tell the person.
- Use `{ "audio": "a-file-name.mp3" }` only if the person gives an audio file instead of a video.
- **Never** give a part its own `recording`.
- **Every** part has `from` and `to`. `to` comes after `from`. A part's `from` is never before the previous part's `to`.
- Take every time from the person or the source. **Never guess a time.** If one is missing, stop and ask.
- Write times as `m:ss` or `h:mm:ss`: `0:42`, `12:05`, `1:02:05`. Count every time from the start of the **whole video**, never from the start of the part.
- **Do not write `minutes` or `checkMinutes`.** Solvix works out the length from the parts' times. It gives 30 seconds to check answers after each part (a Module Mock: 2 minutes in all; an Express Mock: 30 seconds).
- Each part of an Express file is at most 14 minutes 30 seconds long (an Express Mock lasts 15 minutes with its 30 seconds of checking time).
- Do not add a transcript. There is no transcript field.

### 3. Express or Module, and no repeats

**The file is the same for both. Only `kind` decides what Solvix makes from it:**

| `kind` | Parts in the file | What Solvix makes |
| --- | --- | --- |
| `"module"` | 4 | One Module Mock: all four parts, 40 questions, with 30 seconds to check after each part |
| `"express"` | 1 to 4 | One Express Mock for each part, titled "Title (Part 1)" to "Title (Part 4)"; each part, then 30 seconds to check |

- In both kinds, number the questions **exactly as the source does**, straight through the file (1 to 40 for a full test). Do not number each part from 1.
- Choose `kind` from the **video's title and playlist**:
  - `Solvix Listening Module 01`, in the playlist "Solvix Listening Module": write `"kind": "module"`.
  - `Solvix Listening Express 01`, in the playlist "Solvix Listening Express": write `"kind": "express"`.
- If the title does not say Express or Module, stop and ask.
- **A video is used for Express Mocks or for Module Mocks, never both.** Never make a second file for the same video with the other `kind`.
- Two Express files never use overlapping times of one video.
- **Write the `title` once, with no part.** For an Express file, Solvix names each part's Express Mock itself:

  | You write | Solvix makes |
  | --- | --- |
  | `"title": "ABC"` with 4 parts | "ABC (Part 1)", "ABC (Part 2)", "ABC (Part 3)", "ABC (Part 4)" |
  | `"title": "ABC"` with 1 part | "ABC" |

  Never write `"ABC (Part 1)"`, and never make four files for one video. The checker refuses the title of an Express file of several parts when it ends in a part, such as `(Part 1)`. A plain number is allowed: `"IELTS Listening Express Set 1"`.

### 4. Question groups

Questions come in groups. A group has one Question Type and one instruction, as in the source.

```json
{ "type": "multiple_choice", "instruction": "Choose the correct letter, A, B or C.", "questions": [ ] }
```

Every question has:

| Field | What to write |
| --- | --- |
| `number` | Its number, as in the source. Numbers run 1, 2, 3… through the whole file, none skipped or repeated, in both kinds. A "choose two" question uses two numbers. |
| `answers` | Every accepted answer, as a list, from the answer key. |
| `explanation` | Optional. Why the answer is right, in one short sentence. Write one only if the source explains it. |
| `source` | Optional. The time in the **whole video** where the answer is heard, like `"14:42"`. Only if the source gives it. |
| `whyNot` | Optional. Leave it out unless the source explains why a wrong choice is wrong. |

### 5. Which Question Type: read what the Student does

Choose `type` by what the Student does. Use this table:

| The source says… | `type` |
| --- | --- |
| "Choose the correct letter, A, B or C." | `multiple_choice` |
| "Choose TWO letters, A–E." | `multiple_choice` with `"choose": 2` |
| "Complete the sentences below." (a gap in each sentence) | `sentence_completion` |
| "Complete the notes / form / summary below." | `summary_completion` |
| "Complete the table below." | `table_completion` |
| "Complete the flow chart below." | `flow_chart_completion` |
| "Label the diagram below." (Student types words) | `diagram_label_completion` |
| "Label the map / plan below. Write the correct letter, A–H." | `map_labelling` |
| "What does the speaker say about each…? Choose A–F." (match to a list) | `matching_features` |
| "Answer the questions below. Write NO MORE THAN THREE WORDS." | `short_answer` |
| "Complete … using the words in the box, A–F." | the matching completion type, with `wordList` (see 6.9) |
| "Write Y (or YES) if the statement is true, N (or NO) if it is false." | `yes_no_not_given`, answers `"YES"`, `"NO"` (or `"NOT GIVEN"`) |
| "Write T (or TRUE) if …, F (or FALSE) if …" | `true_false_not_given`, answers `"TRUE"`, `"FALSE"` (or `"NOT GIVEN"`) |

Never write Y, N, T or F as `options` of `matching_features`: use the two types above (decision 214).

Listening cannot use `matching_headings`, `matching_information` or `matching_sentence_endings`.

If a question fits none of these types, do not force it. Leave it out, and tell the person which question it was.

### 6. Every Listening Question Type

#### 6.1 `multiple_choice` (one answer)

```json
{ "type": "multiple_choice", "instruction": "Choose the correct letter, A, B or C.",
  "questions": [
    { "number": 1, "prompt": "Why is the woman calling?",
      "options": [ { "id": "A", "text": "to join the club" },
                   { "id": "B", "text": "to cancel a booking" },
                   { "id": "C", "text": "to ask about prices" } ],
      "answers": ["A"], "source": "0:42" } ] }
```

- At least three options, each with `id` (`A`, `B`…) and `text`. `answers`: exactly one option id.

#### 6.2 `multiple_choice` with `choose` 2 or 3

```json
{ "type": "multiple_choice", "choose": 2, "instruction": "Choose TWO letters, A–E.",
  "questions": [
    { "number": 21, "prompt": "Which TWO problems do the students mention?",
      "options": [ { "id": "A", "text": "…" }, { "id": "B", "text": "…" }, { "id": "C", "text": "…" },
                   { "id": "D", "text": "…" }, { "id": "E", "text": "…" } ],
      "answers": ["B", "D"] } ] }
```

- `choose` sits on the group. Each question has exactly that many answers, and at least two more options than it asks for.
- **It uses `choose` numbers.** This one is questions 21 and 22, so the next question is 23.

#### 6.3 `sentence_completion`

```json
{ "type": "sentence_completion", "wordLimit": 2,
  "instruction": "Complete the sentences below. Write NO MORE THAN TWO WORDS for each answer.",
  "questions": [ { "number": 11, "prompt": "The tour starts at the ____.", "answers": ["main gate"], "source": "7:05" } ] }
```

- The gap is four underscores, `____`, exactly once in `prompt`.

#### 6.4 `summary_completion` (notes, forms and summaries)

```json
{ "type": "summary_completion", "wordLimit": 2,
  "instruction": "Complete the form below. Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.",
  "text": "Name: Sarah {1}\nPostcode: {2}\nDay of visit: {3}",
  "questions": [ { "number": 1, "answers": ["Jennings"] },
                 { "number": 2, "answers": ["DW30 7YZ"] },
                 { "number": 3, "answers": ["Thursday"] } ] }
```

- `text`: the notes, form or summary. Write each gap as `{` its number `}`, exactly once. Use `\n` for a new line.
- These questions have no `prompt`.

#### 6.5 `table_completion`

```json
{ "type": "table_completion", "wordLimit": 2,
  "instruction": "Complete the table below. Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.",
  "table": { "head": ["Room", "Capacity", "Cost per hour"],
             "rows": [ ["Garden room", "{5}", "£40"], ["{6}", "40 people", "£65"] ] },
  "questions": [ { "number": 5, "answers": ["20 people", "twenty people", "20"] },
                 { "number": 6, "answers": ["main hall"] } ] }
```

- `head`: the column titles. Each row has as many cells as `head`. Gaps are `{n}` inside cells.

#### 6.6 `flow_chart_completion`

```json
{ "type": "flow_chart_completion", "wordLimit": 1,
  "instruction": "Complete the flow chart below. Write ONE WORD ONLY for each answer.",
  "steps": [ "Water is collected in a {35}", "It passes through sand filters", "Chlorine kills {36}" ],
  "questions": [ { "number": 35, "answers": ["reservoir"] }, { "number": 36, "answers": ["bacteria"] } ] }
```

- `steps`: the boxes in order, at least two. Gaps are `{n}`.

#### 6.7 `diagram_label_completion`

```json
{ "type": "diagram_label_completion", "wordLimit": 1, "image": "part-4-diagram.png",
  "instruction": "Label the diagram below. Write ONE WORD ONLY for each answer.",
  "questions": [ { "number": 37, "prompt": "Label 37", "answers": ["valve"] } ] }
```

- `image`: the diagram file, with the question numbers printed on it. `prompt`: usually "Label 37".

#### 6.8 `map_labelling`

```json
{ "type": "map_labelling", "image": "part-2-map.png", "optionsReusable": false,
  "instruction": "Label the map below. Write the correct letter, A–H.",
  "options": [ { "id": "A" }, { "id": "B" }, { "id": "C" }, { "id": "D" },
               { "id": "E" }, { "id": "F" }, { "id": "G" }, { "id": "H" } ],
  "questions": [ { "number": 15, "prompt": "Café", "answers": ["C"], "source": "9:10" } ] }
```

- `image`: the map or plan, with the letters printed on it. `options`: the letters. `prompt`: the place to find. `answers`: one letter.

#### 6.9 `matching_features`

```json
{ "type": "matching_features", "optionsReusable": true,
  "instruction": "What does the guide say about each place? Choose the correct letter, A–F. You may use any letter more than once.",
  "options": [ { "id": "A", "text": "closed for repairs" }, { "id": "B", "text": "free entry" },
               { "id": "C", "text": "new this year" } ],
  "questions": [ { "number": 16, "prompt": "The museum", "answers": ["B"] } ] }
```

- `options`: the list to match against. `answers`: one option id. `optionsReusable`: `true` only if the instruction says a letter may be used more than once.

#### 6.10 `short_answer`

```json
{ "type": "short_answer", "wordLimit": 3,
  "instruction": "Answer the questions below. Write NO MORE THAN THREE WORDS for each answer.",
  "questions": [ { "number": 31, "prompt": "What does the speaker say is too high?", "answers": ["ticket prices", "(the) tickets"] } ] }
```

#### 6.11 Choosing from a box of words

When the Student picks words from a box (A–F) instead of writing them, give `wordList` instead of `wordLimit`. The answers are the word ids:

```json
{ "type": "summary_completion",
  "wordList": [ { "id": "A", "text": "cost" }, { "id": "B", "text": "speed" },
                { "id": "C", "text": "comfort" }, { "id": "D", "text": "safety" } ],
  "instruction": "Complete the notes using the words in the box, A–D.",
  "text": "Most travellers want {24}, but the speaker values {25}.",
  "questions": [ { "number": 24, "answers": ["B"] }, { "number": 25, "answers": ["C"] } ] }
```

This works for `summary_completion`, `table_completion`, `flow_chart_completion` and `sentence_completion`.

### 7. Copy, do not rewrite

- Copy instructions, questions, options, notes and table text **exactly** as in the source. Same words, spelling and punctuation.
- Copy the word limit from the instruction into `wordLimit`: "ONE WORD ONLY" is 1, "NO MORE THAN TWO WORDS" is 2, "NO MORE THAN THREE WORDS AND/OR A NUMBER" is 3.

### 8. Answers: the most important part

- Take every answer from the answer key. **Never work out an answer yourself, and never guess.** If an answer is missing or you cannot read it, stop and name the question.
- List every form the key accepts. Where it shows alternatives (`/`, "or", brackets), list each one in `answers`.
- Write optional words in brackets, as the key does: `"(the) library"`.
- Do not add spellings or synonyms the key does not give.
- For choice questions, `answers` holds ids: an option letter (`"C"`) or a word-box id.
- No answer may be longer than the group's `wordLimit`.

### 9. Pictures

- Never put a picture into the JSON, and never use a web link. Write the file name only, such as `part-2-map.png`.
- File names: small letters, digits, hyphens and dots; no spaces.
- Tell the person which picture files to add.

### 10. Safety

- Write plain text only. No HTML, no tags, no scripts and no links in any text.

### 11. When you have finished

The person runs `python3 check.py` and may paste its PROBLEM lines back to you. Fix exactly those lines, then output the whole corrected `test.json` again.

## Copy up to here
