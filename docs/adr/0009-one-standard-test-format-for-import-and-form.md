# One Standard Test Format behind both import and the entry form

Status: accepted, 2026-12-01; revised 2026-12-02 (decisions 92 and 106 to 109: the format is written down, now as version 2 covering every Question Type and Speaking; imports take whole Test folders; imports are never trusted)

Tests reach the Question Bank in two ways: a file imported in the Standard Test Format, or a form filled in by hand. If each had its own rules they would drift apart and a Test valid by one route could break the test screen. So the Standard Test Format is defined once, in [`docs/solvix-test-format/README.md`](../solvix-test-format/README.md) (version 2, with example folders, templates and the checker `check.py`; how to prepare a folder is in `docs/solvix-test-format/HOW-TO-PREPARE.md`), and implemented as one schema with a version number, and both routes produce a value that must pass it before anything is stored. The same schema decides what the test screens can show and what the marker can mark.

## Consequences

- A new Question Type is added in one place: the schema, its screen part, its marker and its form part. A file that uses a type the schema does not know is refused with a message that names the question.
- The schema must agree with `docs/solvix-test-format/README.md` field for field; where they differ, the document is right and the schema is corrected. A change to the format is made to the document first, as a new version.
- The format carries only references to media by file name, never the media itself. An import takes the whole folder: `test.json` with the pictures and audio it names, always zipped: one `.zip` of one Test folder or of many (decision 207, 16 December 2026), each Test checked on its own. Each file is stored in Solvix's own private storage under a random name; the only outside reference allowed is a Listening recording's YouTube video id.
- The schema covers the whole format from Release 1, including Question Types and Speaking whose screens come in later Releases; a Test using them is imported and held as a Draft until its Release.
- An import is never trusted (README section 3, enforced alike by `check.py`): limits on the `.zip` checked while it is unpacked, only allowed file kinds accepted by their content, no name used as a path, pictures re-encoded, nothing run, every import recorded, and every accepted Test arriving as a Draft.
- Correct answers, explanations, `whyNot` reasons and Model Answers are part of a Test but are never sent to the browser while an Attempt is in progress.
