# The Solvix Standard Test Format (version 2)

The one agreed way to write a Test as files, so that it can be uploaded into Solvix's Question Bank without anyone retyping it. It covers every kind of question an Academic IELTS test can have, for Reading, Listening, Writing and Speaking, and the safety rules every upload must meet.

**Start here:**
- Preparing Tests by hand? Read [`HOW-TO-PREPARE.md`](HOW-TO-PREPARE.md).
- Using an AI to turn material into this format? Give it [`AI-INSTRUCTIONS.md`](AI-INSTRUCTIONS.md).
- This page is the full reference. When anything disagrees, this page and `check.py` decide.

## Contents

1. What is in this folder
2. How a Test is handed over
3. Safety: what an upload accepts and refuses
4. Every Test: the top of the file
5. Reading
6. Listening
7. Question groups and every Question Type
8. Writing
9. Speaking
10. Answers, marking and explanations
11. When a Test can be published
12. Which Release can show what
13. Writing JSON without mistakes

## 1. What is in this folder

```
solvix-test-format/
  README.md             this page: the full rules
  HOW-TO-PREPARE.md     the short step-by-step guide for people
  AI-INSTRUCTIONS.md    instructions to give an AI that converts material into this format
  LISTENING-AI-INSTRUCTIONS.md   everything an AI needs to convert Listening material, in one file
  check.py              the checker: run it before handing anything over
  templates/            one blank Test of each kind, with every Question Type it can hold
    reading-express/  reading-module/  listening-express/  listening-module/
    writing-express/  writing-module/  speaking-express/   speaking-module/
  examples/             finished Tests in exactly the shape to hand over
    reading-express-rooftop-gardens/
    reading-module-academic-reading-1/        three passages; 21 of 40 questions (arrives as a Draft)
    listening-express-joining-the-library/    one part of an audio file; + library.mp3 to add
    listening-module-academic-listening-1/    four parts of one YouTube video (id to add)
    writing-express-two-rivers/               with its table picture
    writing-module-academic-writing-1/        with its chart picture
    speaking-module-hometown-and-travel/      + its examiner recordings to add
```

The examples have no recordings (there is no real audio for sample content); the checker lists them as missing.

**Eight kinds of Test:**

| Module | Express (short) | Module (full exam length) |
| --- | --- | --- |
| Reading | One short passage, a few questions, 5 to 15 minutes | Three passages, 40 questions, 60 minutes |
| Listening | One part of a video, a few questions, 30 seconds to check (one file of 1 to 4 parts makes one for each part) | Four parts of one video, 40 questions, 30 seconds to check after each part |
| Writing | One short task, about 10 minutes | Task 1 and Task 2, 60 minutes |
| Speaking | One part, a few questions | Parts 1, 2 and 3 |

A Full Mock is not a file: Solvix puts it together from four Module Tests.

## 2. How a Test is handed over

**One folder for each Test**, holding a file named exactly `test.json` and the pictures and recordings it names:

```
my-tests/
  reading-module-academic-reading-2/
    test.json
  listening-module-academic-listening-2/
    test.json
    part-3-map.png            (the recording is one YouTube video, or one .mp3 here)
  writing-module-academic-writing-2/
    test.json
    task-1-chart.png
```

- **The JSON never contains a picture or a recording.** It names the file (`"image": "task-1-chart.png"`, `"recording": { "audio": "academic-listening-2.mp3" }`), and the file sits in the same folder.
- **No web links to pictures or audio.** On upload Solvix keeps its own private copy of every file, so nothing can break or change because another website changed. The one exception: a recording already on the Solvix YouTube channel (unlisted, adverts off) may be given by its 11-character video id instead of a file.
- **Folder names:** small letters, digits and hyphens, starting with the Module and kind: `reading-module-…`, `listening-express-…`.
- **File names:** small letters, digits, hyphens and dots only; no spaces, no capital letters.

**Uploading:** an Admin zips one Test folder, or a folder holding many Test folders, and uploads the zip on the "Import a Test" page. Each Test in it is checked on its own: one refused Test does not stop the others. Every accepted Test arrives as a **Draft**, which an Admin previews before publishing.

## 3. Safety: what an upload accepts and refuses

A zip from anywhere is never trusted. Only a logged-in Admin can upload, and every upload is checked as follows. `check.py` applies the same checks, so a folder or zip that passes it passes the upload.

| Rule | Limit |
| --- | --- |
| Files accepted | `test.json`, PNG, JPG and WebP pictures, MP3 and M4A recordings. Nothing else: no Word, PDF, HTML, SVG, scripts, programs or hidden files |
| Real file type | Each file is checked by its contents, not its name. A file called `.png` that is not really a PNG is refused |
| `test.json` | 2 MB at most, saved as UTF-8 text |
| A picture | 2 MB at most |
| A recording | 10 MB at most (a full Module as audio must be low quality, about 40 kbps mono, or on YouTube) |
| The zip | 10 MB at most, 300 files at most, 10 MB at most when unpacked. Unpacking stops the moment a limit is passed |
| Paths inside a zip | Plain folders and names only. A name that climbs out of its folder (`../`), starts at the root, or is a link refuses the whole zip |
| Text | Shown to Students as plain text, exactly as typed. HTML or script in a question is never run; the checker warns if it sees any |
| Pictures | Solvix saves its own copy of each picture, which removes anything hidden inside the file |
| Recordings | Must play as audio |
| Storage | Files go straight to Solvix's private storage under random names. Nothing from an upload is ever run, and nothing is unpacked onto the server |
| Record | Every upload is recorded: who, when, and what was accepted or refused |

Use only material Solvix has the right to use in a paid product: nothing copied from published IELTS books, the British Council, IDP, Cambridge or other websites.

## 4. Every Test: the top of the file

```json
{
  "format": 2,
  "module": "reading",
  "kind": "module",
  "title": "Academic Reading 2",
  "minutes": 60,
  "reading": { }
}
```

| Field | What to write |
| --- | --- |
| `format` | `2`. (Files written as `1` are still read.) |
| `module` | `"reading"`, `"listening"`, `"writing"` or `"speaking"`. |
| `kind` | `"express"` or `"module"`. |
| `title` | The name Students see. At most 120 characters. |
| `minutes` | How long the Test lasts: 60 for Reading and Writing Module Tests; for Speaking, the time allowed for the whole Test. **Not for Listening**: Solvix works it out from the parts' times (section 6). |
| `reading`, `listening`, `writing` or `speaking` | The content: exactly one, matching `module`. |

Any field not described on this page is refused, so a mistyped name is caught.

## 5. Reading

```json
"reading": {
  "passages": [
    {
      "title": "The return of the rooftop garden",
      "paragraphs": [
        { "letter": "A", "text": "In many fast-growing cities, flat concrete roofs…" },
        { "letter": "B", "text": "Supporters say that a planted roof…" }
      ],
      "groups": [ ]
    }
  ]
}
```

- **Express: one passage. Module: three passages**, with their questions numbered 1 to 40 straight through.
- `paragraphs`: one entry per paragraph, in order. Give letters (`A`, `B`, `C`… none skipped) whenever a question refers to paragraphs; otherwise leave `letter` out.
- `groups`: the question groups belonging to this passage, in the order Students meet them. See section 7.

## 6. Listening

**One recording for the whole Test.** Upload each video (or audio file) once, whole. Never cut it into parts. Each part gives the time it starts and ends in that recording, and Solvix plays only those stretches, one after another. For an AI converting Listening material, give it `LISTENING-AI-INSTRUCTIONS.md`: it holds everything in one file.

**A Module Mock: four parts of one video**

```json
{
  "format": 2, "module": "listening", "kind": "module", "title": "Academic Listening 1",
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

**Express Mocks: the same shape, with `"kind": "express"`**

An Express file is written exactly like a Module file. Only `kind` differs. It holds 1 to 4 parts of another video, and on import **each part becomes its own Express Mock**, titled with `(Part 1)`, `(Part 2)`… after the file's title:

```json
{
  "format": 2, "module": "listening", "kind": "express", "title": "Listening Express 1",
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

This file makes four Express Mocks: "Listening Express 1 (Part 1)" to "Listening Express 1 (Part 4)". **Write the title once, with no part:** Solvix adds `(Part 1)`, `(Part 2)`… itself, and the checker refuses one at the end of an Express file's title when the file has several parts. A plain number is allowed, as in "IELTS Listening Express Set 1". A file with one part keeps its title as written. Each one plays its own part, then gives 1 minute to check. Each one **keeps its question numbers**: the Express Mock made from Part 3 shows questions 21 to 30, because the recording says "questions 21 to 24". So a Listening Express file may also hold only a later part and start past 1; its numbers must still run on with none skipped.

- **`kind` decides what the file becomes:**
  - `"module"`: one Module Mock with four parts and 40 questions.
  - `"express"`: one Express Mock for each part (1 to 4 parts). Each part is at most 14 minutes 30 seconds long.
- Number the questions exactly as the source does, straight through the file (1 to 40 for a full test), in both kinds.
- `recording`: the one recording, given once for the whole Test: `{ "youtube": "dQw4w9WgXcQ" }` (the 11-character video id, not the whole link) or `{ "audio": "a-file.mp3" }` (a file in the folder).
- `from` and `to` on **every** part: where the part starts and ends in the recording. `to` comes after `from`. A part's `from` is never before the previous part's `to`. Any gap between parts is skipped.
- Times are written `m:ss` or `h:mm:ss`: `0:42`, `12:05`, `1:02:05`. They count from the start of the **whole** recording, never from the part's start. This holds for each question's `source` too.
- **No `minutes`, no `checkMinutes`.** Solvix works out how long the Test lasts from the parts' times, then gives a fixed time to check answers: **30 seconds after each part** (decision 215, 16 December 2026). A Module Mock plays Part 1, stops for 30 seconds, plays Part 2, and so on; the Student sees a part's questions when that part starts. An Express Mock lasts 15 minutes at most, so each Express part is at most 14 minutes 30 seconds long.
- A part has no `recording` of its own; the checker refuses one.
- `groups`: as for Reading (section 7); `source` is the time in the recording where the answer is heard.

**No repeats.** A Student must never hear the same recording in two Tests.
- A video (or audio file) is used by **Express Mocks or by Module Mocks, never both**. Solvix refuses a Test that breaks this.
- Two Express Mocks never use overlapping times of one video. Solvix refuses this too.
- Keep the two kinds apart on YouTube, by name and by playlist:
  - Module videos: titled `Solvix Listening Module 01`, `… 02`, in the playlist **Solvix Listening Module**.
  - Express videos: titled `Solvix Listening Express 01`, `… 02`, in the playlist **Solvix Listening Express**.
- Upload every video **unlisted**, with adverts off.

## 7. Question groups and every Question Type

Questions come in groups, as in the real exam: a few questions of one Question Type under one instruction.

```json
{ "type": "true_false_not_given", "instruction": "Do the following statements agree with…", "questions": [ ] }
```

**Every question has:**

| Field | What to write |
| --- | --- |
| `number` | Its number. Numbers run 1, 2, 3… through the whole Test, none skipped or repeated (a Listening Express may start past 1, see section 6). A "choose two" question uses two numbers (7.3). |
| `answers` | Every accepted answer, as a list. See each type, and section 10. |
| `explanation` | Optional. Why the correct answer is right, in a sentence or two. Shown to Max Students as "Why this is right". |
| `source` | Optional (needed for Matching Headings). Reading: the paragraph letter, `"C"`. Listening: the time in the recording, `"1:42"`. |
| `whyNot` | Optional, can be left out for now. Why a wrong choice is wrong: on a True / False / Not Given or Yes / No / Not Given question, or a Matching Information or Matching Features question (a map from each wrong letter to its reason), or on each wrong option of a choice question. Never for the correct answer. Shown to Max where written. |

**Every Question Type at a glance:**

| `type` | Reading | Listening | What the Student does | Published from |
| --- | --- | --- | --- | --- |
| `multiple_choice` | Yes | Yes | Picks one option, or two or three with `choose` | Release 1 |
| `true_false_not_given` | Yes | Yes | Picks TRUE, FALSE or NOT GIVEN | Release 1 |
| `yes_no_not_given` | Yes | Yes | Picks YES, NO or NOT GIVEN | Release 1 |
| `matching_headings` | Yes | | Picks a heading for each paragraph | Release 1 |
| `sentence_completion` | Yes | Yes | Types words into a gap in a sentence | Release 1 |
| `summary_completion` | Yes | Yes | Types into numbered gaps in a summary, notes or a form | Release 1 |
| `matching_information` | Yes | | Picks which paragraph contains a piece of information | Release 1 |
| `matching_features` | Yes | Yes | Matches statements to a list (people, places, dates) | Release 1 |
| `matching_sentence_endings` | Yes | | Picks the ending for each sentence beginning | Release 3 |
| `table_completion` | Yes | Yes | Types into gaps in a table | Release 1 |
| `flow_chart_completion` | Yes | Yes | Types into gaps in the steps of a process | Release 1 |
| `diagram_label_completion` | Yes | Yes | Types the labels of a diagram | Release 1 |
| `map_labelling` | | Yes | Picks the letter on a map or plan for each place | Release 1 |
| `short_answer` | Yes | Yes | Types a short answer to a question | Release 1 |

Prepare all of them now: a Test that uses a later Question Type is accepted and kept as a Draft until Solvix can show that type.

### 7.1 `multiple_choice` (one answer)

```json
{ "type": "multiple_choice", "instruction": "Choose the correct letter, A, B, C or D.",
  "questions": [
    { "number": 7, "prompt": "According to the passage, smooth road surfaces were first demanded by",
      "options": [ { "id": "A", "text": "car manufacturers." },
                   { "id": "B", "text": "local councils.", "whyNot": "Councils received the requests; they did not make them." },
                   { "id": "C", "text": "cycling clubs." }, { "id": "D", "text": "factory owners." } ],
      "answers": ["C"], "explanation": "Paragraph B: cyclists organised themselves into clubs that pressed councils.", "source": "B" } ] }
```

- At least three options, each with an `id` (`A`, `B`…) and `text`. `answers`: exactly one option id.

### 7.2 `true_false_not_given` and `yes_no_not_given`

```json
{ "number": 2, "prompt": "A planted roof always cools the rooms below by three degrees.",
  "answers": ["FALSE"], "explanation": "Paragraph B gives two to three degrees and says it depends on the soil.", "source": "B",
  "whyNot": { "TRUE": "Optional: why TRUE is wrong.", "NOT GIVEN": "Optional: why NOT GIVEN is wrong." } }
```

- `answers`: exactly `"TRUE"`, `"FALSE"` or `"NOT GIVEN"` (or `"YES"`, `"NO"`, `"NOT GIVEN"`), in capitals.
- True / False / Not Given checks **information** in the passage; Yes / No / Not Given checks the **writer's views or claims**. Use the one the source material uses.

### 7.3 `multiple_choice` with `choose` 2 or 3

```json
{ "type": "multiple_choice", "choose": 2, "instruction": "Choose TWO letters, A to E.",
  "questions": [
    { "number": 26, "prompt": "Which TWO benefits of night trains does the writer mention?",
      "options": [ { "id": "A", "text": "…" }, { "id": "B", "text": "…" }, { "id": "C", "text": "…" }, { "id": "D", "text": "…" }, { "id": "E", "text": "…" } ],
      "answers": ["B", "D"] } ] }
```

- `choose` sits on the group. Each question gets exactly that many answers, in any order, and at least two more options than it asks for.
- **It uses `choose` numbers**: this one is questions 26 and 27, so the next question is 28.

### 7.4 `matching_headings`

```json
{ "type": "matching_headings", "instruction": "Choose the correct heading for each paragraph from the list of headings.",
  "headings": [ { "id": "i", "text": "A short period of success" }, { "id": "ii", "text": "Roads improved for a new kind of traveller" },
                { "id": "iii", "text": "From luxury to everyday transport" } ],
  "questions": [ { "number": 1, "prompt": "Paragraph A", "answers": ["iii"], "source": "A" } ] }
```

- More headings than questions. `source` (the paragraph's letter) is needed. `answers`: one heading id.

### 7.5 `matching_information`

```json
{ "type": "matching_information", "optionsReusable": true,
  "instruction": "Which paragraph contains the following information? Write the correct letter, A to E. You may use any letter more than once.",
  "questions": [ { "number": 23, "prompt": "a reason why sleeping cars were withdrawn", "answers": ["A"], "source": "A",
                   "whyNot": { "C": "Optional: paragraph C describes the new cars, not why the old ones went." } } ] }
```

- The choices are the passage's paragraph letters, so there is no list. `answers`: one letter. `optionsReusable`: `true` when a letter may be used more than once.
- `whyNot` (optional): for a tempting wrong letter, why it is wrong. Only letters of the passage's paragraphs, never the answer.

### 7.6 `matching_features`

```json
{ "type": "matching_features", "optionsReusable": true,
  "instruction": "Match each statement with the correct researcher, A, B or C. You may use any letter more than once.",
  "options": [ { "id": "A", "text": "Dr Anna Weber" }, { "id": "B", "text": "Professor Ravi Menon" }, { "id": "C", "text": "Dr Lucy Hart" } ],
  "questions": [ { "number": 24, "prompt": "Rhythm helps memory more than melody does.", "answers": ["B"],
                   "whyNot": { "A": "Optional: Dr Weber studied melody, not rhythm." } } ] }
```

- `options`: the list to match against (people, places, dates, theories). `answers`: one option id. Listening uses it too ("What does the speaker say about each place?").
- `whyNot` (optional): for a tempting wrong option, why it is wrong. Only ids in `options`, never the answer.

### 7.7 `matching_sentence_endings`

```json
{ "type": "matching_sentence_endings", "instruction": "Complete each sentence with the correct ending, A to E.",
  "options": [ { "id": "A", "text": "were expensive to staff." }, { "id": "B", "text": "offer private cabins." },
               { "id": "C", "text": "…" }, { "id": "D", "text": "…" }, { "id": "E", "text": "…" } ],
  "questions": [ { "number": 25, "prompt": "Many of the new carriages", "answers": ["B"] } ] }
```

- More endings than questions. `answers`: one ending id.

### 7.8 `sentence_completion`

```json
{ "type": "sentence_completion", "wordLimit": 2,
  "instruction": "Complete the sentences. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
  "questions": [ { "number": 4, "prompt": "Some families sell their extra vegetables to their ____.", "answers": ["neighbours", "neighbors"], "source": "C" } ] }
```

- The gap is four underscores, `____`, exactly once. `wordLimit` (1 to 5) on the group must match the instruction.

### 7.9 `summary_completion` (also notes and forms)

```json
{ "type": "summary_completion", "wordLimit": 1,
  "instruction": "Complete the summary below. Choose ONE WORD ONLY from the passage for each answer.",
  "text": "By the 1920s, growing {10} networks had moved cyclists to the side, and streets were designed around {11}.",
  "questions": [ { "number": 10, "answers": ["tram"] }, { "number": 11, "answers": ["engines"] } ] }
```

- `text`: the summary, notes or form, with each gap written as `{` its question number `}`, exactly once. Line breaks for notes and forms: `\n`.
- These questions have no `prompt`.

### 7.10 `table_completion`

```json
{ "type": "table_completion", "wordLimit": 2,
  "instruction": "Complete the table below. Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.",
  "table": { "head": ["Room", "Capacity", "Cost per hour"],
             "rows": [ ["Garden room", "{28}", "Rs 800"], ["{29}", "40 people", "Rs 1,200"] ] },
  "questions": [ { "number": 28, "answers": ["20 people", "twenty people", "20"] }, { "number": 29, "answers": ["main hall"] } ] }
```

- `head`: the column titles. `rows`: each row has as many cells as `head`. Gaps are `{n}` inside cells.

### 7.11 `flow_chart_completion`

```json
{ "type": "flow_chart_completion", "wordLimit": 1,
  "instruction": "Complete the flow chart. Write ONE WORD ONLY for each answer.",
  "steps": [ "Water is collected in a {30}", "It passes through sand filters", "Chlorine is added to kill {31}" ],
  "questions": [ { "number": 30, "answers": ["reservoir"] }, { "number": 31, "answers": ["bacteria"] } ] }
```

- `steps`: the boxes of the flow chart, in order, at least two. Gaps are `{n}`.

### 7.12 Choosing from a word list (summary, table, flow chart, sentence)

When Students pick answers from a box of words instead of writing them, give `wordList` instead of `wordLimit`; the answers are its ids:

```json
{ "type": "summary_completion",
  "wordList": [ { "id": "A", "text": "cost" }, { "id": "B", "text": "speed" }, { "id": "C", "text": "comfort" }, { "id": "D", "text": "safety" } ],
  "instruction": "Complete the summary using the list of words, A to D, below.",
  "text": "Travellers chose flights for their {12}, but night trains offer more {13}.",
  "questions": [ { "number": 12, "answers": ["B"] }, { "number": 13, "answers": ["C"] } ] }
```

### 7.13 `diagram_label_completion`

```json
{ "type": "diagram_label_completion", "wordLimit": 1, "image": "passage-3-diagram.png",
  "instruction": "Label the diagram below. Choose ONE WORD ONLY from the passage for each answer.",
  "questions": [ { "number": 32, "prompt": "Label 32", "answers": ["valve"] } ] }
```

- `image`: the diagram, with the question numbers printed on it where the labels go. `prompt`: what the Student sees beside the answer box, usually "Label 32".

### 7.14 `map_labelling` (Listening)

```json
{ "type": "map_labelling", "image": "part-3-map.png", "optionsReusable": false,
  "instruction": "Label the map below. Write the correct letter, A to G.",
  "options": [ { "id": "A" }, { "id": "B" }, { "id": "C" }, { "id": "D" }, { "id": "E" }, { "id": "F" }, { "id": "G" } ],
  "questions": [ { "number": 7, "prompt": "Café", "answers": ["C"], "source": "1:10" } ] }
```

- `image`: the map or plan with the letters printed on it. `options`: the letters (text optional). `prompt`: the place to find. `answers`: one letter.

### 7.15 `short_answer`

```json
{ "type": "short_answer", "wordLimit": 3,
  "instruction": "Answer the questions below. Choose NO MORE THAN THREE WORDS from the passage for each answer.",
  "questions": [ { "number": 33, "prompt": "What do critics say is still too high?", "answers": ["ticket prices", "(the) tickets"] } ] }
```

## 8. Writing

```json
"writing": {
  "tasks": [
    { "task": 1, "text": "The chart shows…", "image": "task-1-chart.png", "minWords": 150, "modelAnswer": "The bar chart compares…" },
    { "task": 2, "text": "Some people think…", "minWords": 250, "modelAnswer": "Whether young adults should…" }
  ]
}
```

- **Express: one task. Module: Task 1 then Task 2.**
- `task`: `1` or `2`, which set of Criteria applies.
- `text`: the task exactly as the Student reads it.
- `image`: for Task 1, the chart, graph, table, map, process or diagram, as a picture file in the folder.
- `minWords`: 150 for Task 1 and 250 for Task 2 in a Module Test; whatever suits a short Express task (for example 50).
- `modelAnswer`: a genuinely good answer, at least `minWords` long. It is the **only** ideal answer Students see; AI never writes one. Separate paragraphs with `\n\n`.

## 9. Speaking

Speaking is published from Release 2; prepare it now.

```json
"speaking": {
  "parts": [
    { "part": 1, "questions": [
        { "text": "Where is your hometown?", "recording": { "audio": "part-1-question-1.mp3" }, "modelAnswer": "I'm from Pokhara…" } ] },
    { "part": 2,
      "cueCard": { "topic": "Describe a journey you remember well.", "points": ["where you went", "how you travelled", "who you were with"],
                   "closing": "and explain why you remember this journey well." },
      "prepSeconds": 60, "talkSeconds": 120, "recording": { "audio": "part-2-instructions.mp3" },
      "followUp": "Would you like to make that journey again?", "modelAnswer": "I'd like to talk about…" },
    { "part": 3, "questions": [
        { "text": "Why do people enjoy travelling to new places?", "recording": { "audio": "part-3-question-1.mp3" }, "modelAnswer": "I think…" } ] }
  ]
}
```

- **Express: one part. Module: Parts 1, 2 and 3, in order.**
- **Parts 1 and 3:** a list of `questions`, each with the examiner's `text`, its `recording` (the examiner asking it) and an optional `modelAnswer`.
- **Part 2:** a `cueCard` (`topic`, 2 to 5 `points`, optional `closing`), `prepSeconds` (normally 60), `talkSeconds` (normally 120), an optional `recording` of the examiner's instructions, an optional `followUp` question, and a `modelAnswer` for the talk.
- One recording per question, each just the examiner's voice asking it.

## 10. Answers, marking and explanations

Reading and Listening are marked by the computer comparing the Student's answer with yours, by fixed rules. No AI is used. So:

- **List every answer that should be marked right**: each spelling (`"neighbours"`, `"neighbors"`), each accepted wording (`"two weeks"`, `"fortnight"`), numbers both ways (`"8"`, `"eight"`). Anything not listed is marked wrong.
- **Optional words go in brackets**: `"(the) library"` accepts "library" and "the library".
- Capital letters, extra spaces and a final full stop never matter.
- No accepted answer may be longer than the group's `wordLimit`. A Student's answer over the limit is marked wrong, as in the real exam, and told why.
- Writing (and later Speaking) Module Tests are marked by AI against the four public Criteria. The Model Answer is what the Student is shown as the ideal; AI never writes one.

**What Students see**, which is why the optional fields matter:

| | Basic | Plus | Max |
| --- | --- | --- | --- |
| Any Express Test | Right or wrong, the correct answer; Writing: the Model Answer | Same | Same |
| Reading, Listening Module Test | | Right or wrong, the correct answer, a Band Score | Also `explanation` ("Why this is right") and, where written, `whyNot` ("Why your answer is wrong") |
| Writing Module Test | | AI band for each Criterion, counted facts, Model Answer | Also what went wrong or could have been better in their answer |

Write `explanation` for every question you can. Leave `whyNot` out for now; it can be added later without changing anything else.

## 11. When a Test can be published

A Test that passes the checks arrives as a Draft. It can be published when:

| Test | Rule |
| --- | --- |
| Reading Express | One passage; 15 minutes at most |
| Reading Module | Three passages; 40 questions; 60 minutes |
| Listening Express | 1 to 4 parts, each with `from` and `to` and at most 14 minutes 30 seconds long; each part becomes its own Express Mock |
| Listening Module | Four parts of one recording, each with `from` and `to`; 40 questions |
| Writing Express | One task with a Model Answer |
| Writing Module | Task 1 and Task 2, each with a Model Answer; 60 minutes |
| Speaking Express | One part, with every recording |
| Speaking Module | Parts 1, 2 and 3, with every recording |

and every file it names is in the folder, and every Question Type it uses is one Solvix can already show (section 12).

## 12. Which Release can show what

| Release | Adds |
| --- | --- |
| 1 | Reading, Listening and Writing; Question Types `multiple_choice` (one answer), `true_false_not_given`, `yes_no_not_given`, `matching_headings`, `sentence_completion`, `summary_completion`; brought forward on 8 December 2026, `matching_information`, `matching_features`, `short_answer` and `diagram_label_completion`; and brought forward on 12 December 2026, `multiple_choice` with `choose`, `table_completion`, `flow_chart_completion`, `map_labelling` and word lists |
| 2 | Speaking |
| 3 | The Full Mock, and `matching_sentence_endings` |

Everything can be prepared and uploaded now; a Test waits as a Draft until its Release.

## 13. Writing JSON without mistakes

- Edit in a plain text editor (VS Code, Notepad++), never Word, which turns quotes into curly quotes.
- Text goes in straight double quotes. A double quote inside text is `\"`; a new line is `\n`; a new paragraph is `\n\n`.
- Items in a list are separated by commas, with no comma after the last one.
- If the checker says "this is not valid JSON", it gives the line and column of the mistake.

## Changes to this format

| Version | Date | What changed |
| --- | --- | --- |
| 2 | 16 December 2026 | Listening: the time to check answers is 30 seconds after each part (it was 2 minutes after a Module Mock and 1 minute after an Express Mock); an Express part may be 14 minutes 30 seconds long. `yes_no_not_given` and `true_false_not_given` may be used in Listening. No file changes shape. |
| 2 | 12 December 2026 | Listening: one `recording` for the whole Test; every part gives its `from` and `to` in it. Express and Module files have the same shape; `kind` decides: a Module file is one Module Mock, an Express file of 1 to 4 parts becomes one Express Mock for each part ("Title #1"…). A part's own `recording`, a Listening `minutes` and `checkMinutes` are refused: Solvix works out the length and gives 2 minutes to check (Module) or 1 (Express). Times may be `h:mm:ss`. One video is used by Express Mocks or Module Mocks, never both. `multiple_choice` with `choose`, word lists, `table_completion`, `flow_chart_completion` and `map_labelling` move to Release 1. A placeholder video id keeps a Test as a Draft in the checker too (decision 204). |
| 2 | 8 December 2026 | `matching_information`, `matching_features`, `short_answer` and `diagram_label_completion` move to Release 1 and may give `whyNot` for a wrong letter. Files written before are still read. |
| 2 | 2 December 2026 | No `transcript` for Listening (none is provided). Every Academic IELTS Question Type (eight more, `choose`, word lists), Speaking, the safety rules for uploads, hand-over folders and zips, `whyNot`, AI instructions. Version 1 files are still read. |
| 1 | 2 December 2026 | Reading, Listening and Writing, Express and Module, six Question Types. |
