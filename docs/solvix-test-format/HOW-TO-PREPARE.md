# How to prepare Tests for Solvix

A short guide for the person preparing test material. The full rules are in [`README.md`](README.md). If you use an AI to do the conversion, give it [`AI-INSTRUCTIONS.md`](AI-INSTRUCTIONS.md).

## What you are making

One folder for each Test. Each folder holds a file called `test.json` and the pictures and recordings that Test needs. When the folders are ready, they are zipped and an Admin uploads the zip into Solvix. Each Test appears as a Draft to preview and publish. Nothing has to be retyped.

There are eight kinds of Test. Start each one from its template:

| You are making | Copy this template | See this finished example |
| --- | --- | --- |
| A short Reading test (one passage) | `templates/reading-express/` | `examples/reading-express-rooftop-gardens/` |
| A full Reading test (three passages, 40 questions, 60 minutes) | `templates/reading-module/` | `examples/reading-module-academic-reading-1/` |
| A short Listening test (one recording) | `templates/listening-express/` | `examples/listening-express-joining-the-library/` |
| A full Listening test (four recordings, 40 questions) | `templates/listening-module/` | `examples/listening-module-academic-listening-1/` |
| A short Writing task | `templates/writing-express/` | `examples/writing-express-two-rivers/` |
| A full Writing test (Task 1 and Task 2) | `templates/writing-module/` | `examples/writing-module-academic-writing-1/` |
| A short Speaking test (one part) | `templates/speaking-express/` | |
| A full Speaking test (Parts 1, 2 and 3) | `templates/speaking-module/` | `examples/speaking-module-hometown-and-travel/` |

Each template shows every kind of question its Module can have, with capital-letter `WRITE …` text to replace. Delete the question groups you do not need; copy the ones you need more of. README section 7 shows each Question Type on its own.

## Step by step

1. **Copy the template folder** and rename it after the Test, in small letters with hyphens: `reading-module-academic-reading-2`.
2. **Open `test.json`** in a plain text editor (VS Code or Notepad++; not Word, which breaks the quotes).
3. **Fill in the top**: `title` (what Students see) and, if needed, `minutes`.
4. **Fill in the content**, replacing every capital-letter placeholder, and delete placeholder lines marked OPTIONAL that you do not use.
5. **Number the questions 1, 2, 3…** through the whole Test, as in the source. A full Reading or Listening Test runs 1 to 40. A "choose TWO" question uses two numbers.
6. **Put the pictures and recordings in the same folder**, with exactly the file names written in `test.json`.
7. **Run the checker** (below) and fix everything it lists as a PROBLEM.
8. **Zip the folders** and hand the zip over.

## The answers: get these exactly right

Reading and Listening are marked by the computer comparing the Student's answer with yours. Nothing else decides.

- **List every answer that should be marked right** in `answers`: each spelling (`"neighbours"`, `"neighbors"`), each accepted wording (`"two weeks"`, `"fortnight"`), numbers both ways (`"8"`, `"eight"`). Anything not listed is marked wrong.
- **Optional words go in brackets**: `"(the) library"` accepts "library" and "the library".
- **Capital letters, extra spaces and a final full stop never matter.**
- **Gap questions need a `wordLimit`** matching the instruction ("NO MORE THAN TWO WORDS" is `2`). No accepted answer may be longer.
- **Choice questions** are answered by the letter or numeral: `"C"`, `"iii"`, `"TRUE"`, `"NOT GIVEN"` (in capitals).

## The explanations: write the first, skip the second for now

- **`explanation`: why this is right.** One or two sentences, ideally pointing to the words in the passage or recording. Students on Max see it under every question of a full test. Write it whenever you can; a question without one still works.
- **`whyNot`: why a wrong choice is wrong.** Optional. **Leave it out for now** (delete the line). It can be added later.
- **`source`: where the answer is.** The paragraph letter for Reading (`"C"`), the time in the recording for Listening (`"1:42"`).

## Pictures and recordings

- **Never paste a picture or recording into the JSON, and never use a web link.** Put the file in the Test's folder and write its name in the JSON.
- **Recordings:** MP3 or M4A, at most 10 MB each (a 30-minute recording fits only at about 40 kbps mono; otherwise use YouTube). Speaking: one file per examiner question, named simply: `part-1-question-1.mp3`.
- **Listening: one recording for the whole Test. Never cut it.**
  - Upload the whole video to the Solvix YouTube channel once, unlisted, adverts off. (Or put one MP3 in the folder.)
  - In `test.json`, give it once: `"recording": { "youtube": "the video id" }`.
  - Give every part its start and end: `"from": "6:30", "to": "13:00"`. Solvix plays only those times.
  - Express and Module files look the same. Only `"kind"` differs:
    - `"kind": "module"`: one Module Mock, four parts.
    - `"kind": "express"`: 1 to 4 parts; each part becomes its own Express Mock. Write the title once, with no number, such as "ABC": Solvix names them "ABC #1", "ABC #2"… (one part keeps "ABC").
  - Times are times in the whole video, like `0:42` or `1:02:05`.
  - Do not write `minutes` or `checkMinutes`. Solvix adds 2 minutes to check after a Module Mock and 1 after an Express Mock.
  - Using an AI to convert Listening material? Give it `LISTENING-AI-INSTRUCTIONS.md`. It holds everything.
- **Listening: no repeats.** A video is for Express Mocks **or** Module Mocks, never both.
  - Title each video with its kind: `Solvix Listening Module 01`, `Solvix Listening Express 01`.
  - Keep them in two playlists: **Solvix Listening Module** and **Solvix Listening Express**.
  - Two Express Mocks never use overlapping times of one video.
  - Solvix refuses a Test that breaks these rules.
- **Pictures:** PNG, JPG or WebP, at most 2 MB, clear and readable on a phone: the chart of a Writing Task 1, a map, a diagram.
- **File names:** small letters, digits and hyphens only, no spaces.

## What may be in the folders (safety)

Only `test.json`, PNG, JPG, WebP, MP3 and M4A files. Solvix refuses everything else, and checks every file is really what its name says. So: no Word or PDF files, no notes, no hidden system files in the folders you zip. Keep your source documents somewhere else.

## Checking your work

You need Python 3 (on most computers already; on Windows, from python.org). In a terminal, from this folder:

```
python3 check.py my-tests/
python3 check.py my-tests.zip
```

It checks every Test and the files beside it, exactly as an upload would, and prints for each:

- **PROBLEM**: must be fixed. A Test with any problem is refused whole.
- **note**: worth fixing, not blocking (a missing explanation, a picture not added yet).
- **Result**: REFUSED; ACCEPTED AS A DRAFT (correct but not ready to publish, and why: unfinished, a file missing, or a Question Type or Speaking that Solvix shows in a later Release); or ACCEPTED.

## Rules

- Only material Solvix has the right to use. Nothing copied from published IELTS books, the British Council, IDP, Cambridge or other websites.
- If your material has a question that no Question Type can hold, do not force it: note it and send it with the folder.
