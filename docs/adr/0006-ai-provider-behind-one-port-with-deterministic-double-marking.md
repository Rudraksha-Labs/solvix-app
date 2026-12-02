# The AI Provider sits behind one port, and Writing is marked deterministically and twice

Status: accepted, 2026-12-01; revised 2026-12-02 (decisions 94 to 101). The first version's Marking Check (a provider had to agree with a teacher's marks on a kept set of answers before marking Students) is superseded: no teacher marks answers, and the check is replaced by the rules below.

AI is used for Writing only (Reading and Listening are marked by fixed rules from the answers uploaded with each Test), and only for Module Mocks. Marking is done by an outside AI Provider that an Admin can change in Settings (provider, pinned model and API key), using the Vercel AI SDK to speak to each provider. Because a model can mark harder or easier, or differently from one call to the next, the AI is never asked for a band:

- **Code counts** everything countable: words and the under-length rule, paragraphs, sentences, word variety, repeated words, linking words, spelling against a dictionary.
- **The AI answers a fixed checklist** of yes or no questions for each of the four Criteria, written in our own words from the public band descriptors and kept in one place with a version number. At the detailed depth (Max) it also says what went wrong in the Student's answer, with quotes; that text never affects a band.
- **Code turns the answers into bands** by fixed rules. Each task's band is the average of its four Criteria; the Writing band weights Task 2 double; both are rounded to the nearest half band with a quarter rounding up.
- **Steady by design:** randomness off, a pinned model version, a versioned checklist. Each marking records its provider, model and checklist version.
- **Marked twice, as in the real exam.** Every answer is marked twice, in two fixed arrangements of the checklist. A disagreement of more than half a band on any Criterion, or a Writing band 1.5 bands or more from the Student's latest Reading and Listening bands, brings a third marking and a flag.
- **People read it.** The admin AI Marking page shows the provider's health, failed Markings with "Run again", flagged Markings with every marking side by side, and a random sample of recent Markings drawn daily. An Admin may keep a band or change it with a reason; the Student is told and the change is recorded.

## Considered options

- **Ask the AI for a band, gated by a Marking Check against a teacher's marks.** The first plan. Superseded: the owner decided that no teacher marks answers, and a band chosen by the AI is neither repeatable nor explainable.
- **A checklist answered by the AI, bands worked out by code, double marking with flags and an admin sample.** Chosen.

## Consequences

- The rest of the application asks one module to "mark this Writing answer at this depth" and never knows which provider is behind it. Tests use a fake provider that answers the checklist.
- Changing the provider or the checklist never re-marks an existing Result. The only change to a Result after it is earned is a band an Admin changes on the AI Marking page, recorded with a reason and told to the Student.
- The thresholds and arrangements are fixed in code, not Settings, so that the marking cannot drift through the admin panel.
- The AI never writes an answer for a Student; the only ideal answer shown is the Model Answer uploaded with the Test.
- API keys are stored encrypted and are never shown again after being saved, logged, or sent to the browser.
- Free testing keys may let the provider use what is sent to improve its products. Real Students' answers go through a paid key.
