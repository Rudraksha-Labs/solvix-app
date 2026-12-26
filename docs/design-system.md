# Solvix design system

How Solvix looks, moves and behaves on screen, on the Student side and the admin side. It is written from the approved prototype, `docs/design/prototype/v1.0.0/` (approved by the owner on 2 December 2026), and every value below is taken from it unless the section "Where this differs from the prototype" says otherwise.

- **Who reads it.** Anyone building a screen. A screen ticket names a prototype screen; this document says which tokens, components and movement to build it with.
- **Order of authority.** Ticket > ADRs > spec > this document > the prototype. Where the prototype and this document disagree, this document is right; where this document and the spec or a decision disagree, they are right and this document is corrected.
- **Words.** Use the words in `docs/GLOSSARY.md` on screen and in code. Product decisions are numbered as in `docs/decisions.md`; spec stories as in `work/2026-12-01-first-release/spec.md`.
- **The one idea** (prototype B, "The playground"): studying feels like play. Everything you press is a chunky piece with a solid lower edge that sinks and springs back; each Module has its own colour and its own drawn shape, carried from Home to the Result. A running test is calm. A Result is a celebration.

---

## 1. Rules

Numbered so that a ticket or a review can cite them ("breaks DS-4"). Each holds on every screen, Student and admin, light and dark.

1. **DS-1 Tokens only.** Colours, font sizes, spacing, radii, shadows, durations and easings come from the tokens in this document. No raw hex, `rgb()`, px size or shadow appears in a component. (A new token is added here first, then used.)
2. **DS-2 One spacing scale.** Every margin, padding and gap is a `--sp-*` token (section 4). Only 1 px hairlines and clearances over 48 px are outside it (decision 126).
3. **DS-3 Gap, not margins.** Siblings are spaced with `gap` on their parent (grid or flex). Related things sit closer together than unrelated ones: inside a group the step is smaller than between groups.
4. **DS-4 Status is never colour alone.** Every status colour comes with a word or a shape: right and wrong carry "Correct" or "Wrong" and a tick or a cross; a support ticket's status is a word and a drawn shape; a Tier badge carries the Tier's name (and a mark for a paid Tier); the timer's warnings carry words; a "Trial" is a word in a dashed pill.
5. **DS-5 Sentence case.** Every heading, button, label, tab and menu item is in sentence case ("Start the test", "Take this Test again"). Glossary words keep their capitals (Module, Express Mock, Band Score, Monthly Allowance, Premium Request, Tier names).
6. **DS-6 Glossary words.** On screen, in code, in field names and in tests. Never a word from a glossary entry's _Avoid_ list.
7. **DS-7 A Band Score is an estimate.** Every place that shows one says so: the stamp's label ("est. band", "estimate"), the "Estimated Band Score" line, or "estimate" in the text beside it.
8. **DS-8 Text on a Module colour is ink.** Text and glyphs on a filled Module colour (coral, sky, sun, mint) or on gold are always `--on-m` (deep ink), in both themes. On violet (`--brand`) it is `--on-brand`.
9. **DS-9 Settings, not code.** No Tier name, price, Monthly Allowance or Trial value is written into a component. Tiers are styled by their **rank** (0 the free Tier, 1 the lower paid Tier, 2 the higher), never by their id or name (ADR 0003).
10. **DS-10 Answers in a test are violet; right and wrong only on a Result.** During a running test a chosen answer is Solvix violet in every Module and no green or red appears; on a Result right is green and wrong is red, always with the word and the mark (section 2.5; decisions 133 and 134).
11. **DS-11 A running test is still.** Nothing moves inside a running test except the timer and the saving sign; the only other change is the instant press response of the control the Student touched (section 11.4).
12. **DS-12 Movement is kind.** Animations follow section 11, never delay an action, and are off when the device asks for less motion or the Student turns Animations off.
13. **DS-13 Light and dark.** Every screen works in both themes, by tokens alone. The sign-up and log-in pages (Student and Admin) are always light and have no theme switch (decision 117).
14. **DS-14 Every width.** Every screen works at 1440, 1024, 820, 390 and 360 px with no sideways page scroll. The phone layout is designed, not shrunk (section 12).
15. **DS-15 Targets of at least 44 px.** Every button, link, field, tab, switch and icon button is at least 44 × 44 px, on the admin side too.
16. **DS-16 Visible focus.** Every focusable thing shows the focus ring (section 10.1) when reached by keyboard. Nothing removes an outline without putting one back.
17. **DS-17 Labels.** Every field has a visible label; every icon-only button has an accessible name (`aria-label`); decorative SVGs are `aria-hidden`.
18. **DS-18 Dialogs.** A dialog is a native modal `<dialog>`: focus moves in, Escape closes it, focus returns to what opened it. Its buttons sit in one row, the safe choice first (section 10.7).
19. **DS-19 Solvix's own scrollbar.** Every page and pane that scrolls up and down shows Solvix's slim, rounded scrollbar (`--scrollbar`, 12 px with a 3 px clear edge; the thumb `--scroll-thumb`, the ink at 28 %, so it follows light and dark), turning `--scroll-thumb-hover` (violet) and a little wider under the pointer; the track is clear. Sideways rows of controls (filters, tabs) show none; a wide table may. A pane that has more still fades at its edge. Phones keep their own overlay indicator (decision 183, replacing decision 67's hidden scrollbars).
20. **DS-20 Loading shapes, not blank screens.** A page still loading shows the Solvix loader, the mark's corner chase; the words "Getting it ready…" show under it only on a full load or reload, never when a page or tab switches inside Solvix (decision 212); a part of a page still loading shows a loading shape the size of what is coming (section 10.17).
21. **DS-21 "Coming soon".** Every planned feature not built yet carries the same "Coming soon" tag (section 10.12; decision 130).
22. **DS-22 Contrast.** Text passes WCAG AA (4.5 : 1, or 3 : 1 for text of 24 px and over, or 18.7 px bold); the token pairs in section 2.8 are checked.
23. **DS-23 Student text is text.** Anything a person or an import typed is shown as plain text, never as HTML.

---

## 2. Colour

Every colour is a CSS custom property on `:root`, with its dark value under `[data-theme="dark"]` (in the application: the `dark` class or attribute on `<html>`, see section 15). The names are the prototype's; keep them.

### 2.1 Ground and text

| Token       | Light                | Dark               | Use                                                                     |
| ----------- | -------------------- | ------------------ | ----------------------------------------------------------------------- |
| `--paper`   | `#FBF6EC`            | `#18151F`          | The page ground (warm paper; warm ink at night)                         |
| `--surface` | `#FFFDF8`            | `#242030`          | Cards, pieces, fields, bars                                             |
| `--sunk`    | `#F3ECDD`            | `#121017`          | Sunk areas: tracks, wells, table heads, the timer, "why" boxes          |
| `--ink`     | `#1D1A39`            | `#F5EFE3`          | Main text                                                               |
| `--ink-2`   | `#55506E`            | `#BCB4C9`          | Secondary text, quiet icons                                             |
| `--line`    | `#E4D9C3`            | `#3A3349`          | Borders and dividers                                                    |
| `--edge`    | `#D2C4A8`            | `#09070D`          | The solid lower edge of a neutral piece                                 |
| `--mark`    | `#FFE27A`            | `#6A5810`          | Highlighted text in a passage; text selection; a pressed tool in a test |
| `--shade`   | `rgb(29 26 57 / .5)` | `rgb(0 0 0 / .65)` | Behind a dialog or sheet                                                |

### 2.2 Solvix violet (the brand)

Solvix's own actions (primary buttons, links, the Help button, the allowance tokens, a chosen answer in a test) and the lower paid Tier.

| Token          | Light     | Dark      |
| -------------- | --------- | --------- |
| `--brand`      | `#6547E8` | `#9C87FF` |
| `--brand-edge` | `#4329B8` | `#6149CF` |
| `--on-brand`   | `#FFFFFF` | `#1D1A39` |
| `--brand-soft` | `#ECE7FF` | `#2E2750` |
| `--brand-ink`  | `#4A30C4` | `#BBADFF` |

### 2.3 The Modules

Each Module has a colour, an edge, a soft tint and an ink for text on the tint. Text on the full colour is `--on-m` (`#1D1A39`) in both themes (DS-8).

| Module          | `--{m}` light / dark  | `--{m}-edge`          | `--{m}-soft`          | `--{m}-ink`           | Shape                          |
| --------------- | --------------------- | --------------------- | --------------------- | --------------------- | ------------------------------ |
| Reading (coral) | `#FF6F5B` / `#FF806E` | `#D24A37` / `#B94535` | `#FFE6E0` / `#3E2529` | `#A82B1A` / `#FFA89B` | an open book (two pages)       |
| Listening (sky) | `#45ABF5` / `#5DB8F8` | `#1C7FCC` / `#2577B8` | `#DDF0FF` / `#1D3046` | `#0B5A98` / `#8FCDFB` | a dot with two sound arcs      |
| Writing (sun)   | `#FFC736` / `#FFCD4D` | `#D69A00` / `#B5860B` | `#FFF1C9` / `#3A3120` | `#765000` / `#FFD875` | a thick nib stroke over a line |
| Speaking (mint) | `#43D1A8` / `#55D8B1` | `#1E9F7B` / `#1F8F70` | `#D8F6EC` / `#1B3731` | `#0A6A4F` / `#7FE4C5` | a speech bubble                |

**The Module context.** A component never names a Module's colour directly. It reads four context tokens, `--m`, `--m-edge`, `--m-soft`, `--m-ink` (and `--on-m`), which an ancestor sets with `data-m`:

- `data-m="reading" | "listening" | "writing" | "speaking"`: that Module's four colours; `--on-m` is ink.
- `data-m="full"` or `"brand"`: violet; `--on-m` is `--on-brand`. (The Full Mock's shape is four quarter-rounds, the Solvix mark's family.)
- `data-m="gold"`: the higher paid Tier's gold; `--on-m` is ink.
- `data-m="paper"`: neutral (surface, edge, sunk, ink-2); used for the free Tier.
- No `data-m`: violet.

### 2.4 Status

| Token                    | Light                 | Dark                  | Meaning                                                              |
| ------------------------ | --------------------- | --------------------- | -------------------------------------------------------------------- |
| `--ok` / `--ok-soft`     | `#0A6A4F` / `#D8F6EC` | `#7FE4C5` / `#1B3731` | Right, done, approved, resolved, saved                               |
| `--bad` / `--bad-soft`   | `#A82B1A` / `#FFE6E0` | `#FFA89B` / `#3E2529` | Wrong, refused, failed, an error                                     |
| `--warn` / `--warn-soft` | `#765000` / `#FFF1C9` | `#FFD875` / `#3A3120` | Waiting, in progress, needs attention, the timer's last five minutes |

Every use carries a word or a shape as well (DS-4).

### 2.5 Answers: in a test and on a Result

**During a running test** (decision 133, story 272). A chosen answer (an option, a choice of three such as True / False / Not given, a heading, a filled gap, a chosen item in a list) and an answered question on the question strip are **Solvix violet in every Module**, never the Module's own colour (Reading's coral looked like "wrong"). Implementation: inside the test frame the answer controls and the strip set the Module context to violet (`--m: var(--brand)`, and the edge, soft and ink likewise). **No green and no red appear anywhere in a running test**: not on answers, flags, the strip, the saving sign or the timer (see 10.9 and 10.10 for the flag and the timer).

**On a Result** (decision 134, story 273). Right is green, wrong is red, never by colour alone:

| Where                                               | Right                                                                                                                                                          | Wrong                                                                      |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| A question's row                                    | border `--ok` mixed 45 % into `--line`, ground `--ok-soft` mixed 45 % into `--surface`; the number box `--ok` on `--ok-soft`; "Correct" with a tick, in `--ok` | the same with `--bad`; "Wrong" with a cross, in `--bad`                    |
| The Student's answer                                | shown plainly                                                                                                                                                  | struck through (1.5 px), in `--bad`, with "Wrong" and the cross not struck |
| The correct answer                                  | in `--ok`, beside the Student's wrong one, labelled "Correct answer"                                                                                           |                                                                            |
| The row of question boxes on an Express Mock Result | `--ok-soft` box, `--ok` border and tick, a lower edge of `--ok` darkened 30 %                                                                                  | `--bad-soft` box, `--bad` border and cross, likewise                       |

Tokens: `--ok`, `--ok-soft`, `--bad`, `--bad-soft` (2.4). Their contrast is in 2.8.

### 2.6 Tiers

Styled by rank (DS-9). The names come from Settings.

| Rank | Tier (today's names) | Badge                                                                                               | Mark                                              |
| ---- | -------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| 0    | Basic (free)         | `--surface` ground, `--ink` text, `--line` border, `--edge` lower edge: plain and neutral           | none: no dot and no nudge (decision 87, story 43) |
| 1    | Plus                 | `--brand` ground, `--on-brand` text, `--brand-edge` border and edge                                 | a gem (a square on its point)                     |
| 2    | Max                  | gold: a 160° gradient from `--gold-hi` to `--gold` at 62 %, ink text, `--gold-edge` border and edge | a crown                                           |

Gold tokens:

| Token         | Light     | Dark      |
| ------------- | --------- | --------- |
| `--gold`      | `#DDA52E` | `#E6B347` |
| `--gold-hi`   | `#F3CB62` | `#F6D680` |
| `--gold-edge` | `#96660A` | `#94690F` |
| `--gold-soft` | `#F8E9C2` | `#3B2F15` |
| `--gold-ink`  | `#6A4600` | `#F0C968` |

On the admin side a Tier is a quieter pill (13.2): rank 0 `--sunk`, rank 1 `--brand-soft` with `--brand-ink`, rank 2 `--gold-soft` with `--gold-ink`; a Tier on Trial has a dashed border and the word "trial".

### 2.7 Navigation, charts and the rest

| Token                                  | Light                | Dark            | Use                                                                                                                      |
| -------------------------------------- | -------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `--nav-active`                         | `#7A1F2E`            | `#E0808F`       | Maroon: the outline of the selected tab and Settings section, the unread count, the "New" notification tag (decision 79) |
| `--c-reading`                          | `= --reading-edge`   | `= --reading`   | Reading's line and bars in a chart                                                                                       |
| `--c-listening`                        | `= --listening-edge` | `= --listening` | Listening's in a chart                                                                                                   |
| `--c-writing`                          | `= --writing-edge`   | `= --writing`   | Writing's in a chart                                                                                                     |
| (`--c-speaking` when Speaking arrives) | `= --speaking-edge`  | `= --speaking`  |                                                                                                                          |

Charts use the edge colour in light (the full Module colours are too pale on paper for a 3.5 px line) and the full colour in dark.

### 2.8 Contrast (checked)

WCAG contrast of the main pairs, light / dark. All pass AA for body text (4.5 : 1).

| Text on ground                                              | Light                        | Dark                         |
| ----------------------------------------------------------- | ---------------------------- | ---------------------------- |
| `--ink` on `--paper` / `--surface`                          | 15.5 / 16.4                  | 15.7 / 13.9                  |
| `--ink-2` on `--paper` / `--surface` / `--sunk`             | 7.1 / 7.5 / 6.5              | 9.0 / 7.9 / 9.5              |
| `--on-brand` on `--brand`                                   | 5.8                          | 5.8                          |
| `--brand-ink` on `--brand-soft` / `--surface`               | 7.0 / 8.2                    | 6.9 / 8.0                    |
| `--nav-active` on `--paper` / `--surface`                   | 9.5 / 10.0                   | 6.6 / 5.8                    |
| `--on-m` on Reading / Listening / Writing / Speaking / gold | 6.1 / 6.7 / 10.7 / 8.7 / 7.5 | 6.8 / 7.7 / 11.2 / 9.4 / 8.7 |
| each `--{m}-ink` on its `--{m}-soft`                        | 5.8 / 6.1 / 6.4 / 5.8        | 7.5 / 7.9 / 9.4 / 8.4        |
| `--ok` on `--ok-soft` / `--surface`                         | 5.8 / 6.5                    | 8.4 / 10.4                   |
| `--bad` on `--bad-soft` / `--surface`                       | 5.8 / 6.8                    | 7.5 / 8.6                    |
| `--warn` on `--warn-soft`                                   | 6.4                          | 9.4                          |
| `--gold-ink` on `--gold-soft`                               | 7.0                          | 8.3                          |

A new pair is checked before it is used. Never put `--ink-2` on a Module's soft tint for small text without checking it.

### 2.9 The always-light pages

The sign-up, log-in, confirm-email, forgot-password and reset-password pages (Student and Admin) always use the light values, whatever the person chose, and show no theme switch (decision 117). Build them by forcing the light theme on their root (`data-theme="light"`), not by separate colours.

Their one dark element is the sign-up panel (`.su-hero`): ground `--ink`, text `--paper`, the emphasised word in `--writing`, and the four Module shapes (8.3).

---

## 3. Type

### 3.1 Families

| Token       | Family (fallbacks)                                               | Weights            | Use                                                                                             |
| ----------- | ---------------------------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------- |
| `--display` | Fredoka (ui-rounded, system-ui, sans-serif)                      | 500, 600, 700      | Headings, buttons, numbers that matter (Band Scores, the timer, figures), card titles           |
| `--body`    | Albert Sans (system-ui, -apple-system, "Segoe UI", sans-serif)   | 400, 500, 600, 700 | Everything else                                                                                 |
| `--read`    | Literata (Georgia, "Times New Roman", serif), optical sizes 7–72 | 400, 600           | Reading passages, Writing task text, the Student's own writing, quoted Student text on a Result |
| (mono)      | ui-monospace, SFMono-Regular, Menlo, Consolas                    | 400                | Admin only: a raw import report or JSON (`.ax-pre`)                                             |

In the application the three fonts are loaded with `next/font/google` (self-hosted at build time; no request to Google from the browser) with `display: swap`, and exposed as the three variables.

### 3.2 The scale

One scale, in rem (16 px = 1 rem). Prototype sizes between steps take the nearest step (the same rule as decision 126 for spacing).

| Token       | px  | rem    | Prototype sizes it takes | Typical use                                                              |
| ----------- | --- | ------ | ------------------------ | ------------------------------------------------------------------------ |
| `--fs-2xs`  | 12  | 0.75   | 11, 11.5, 12             | Stamp labels, chart small labels, the Trial pill, uppercase micro-labels |
| `--fs-xs`   | 13  | 0.8125 | 12.5, 13                 | Eyebrows, phone navigation labels, tags, badges, timestamps              |
| `--fs-sm`   | 14  | 0.875  | 13.5, 14                 | Hints, meta lines, small text, status pills                              |
| `--fs-md`   | 15  | 0.9375 | 14.5, 15, 15.5           | Secondary text, admin body, list rows, small buttons                     |
| `--fs-base` | 16  | 1      | 16, 16.5                 | Body text (Student side)                                                 |
| `--fs-lg`   | 17  | 1.0625 | 17                       | Buttons, question rows' titles, card headings on the admin side          |
| `--fs-xl`   | 18  | 1.125  | 18                       | `h3`; the reading size of a passage (`--rs`)                             |
| `--fs-2xl`  | 20  | 1.25   | 19, 20                   | Small section headings, the timer on a phone, test card titles           |
| `--fs-3xl`  | 22  | 1.375  | 22                       | `h2` on a phone; figures in a stat                                       |
| `--fs-4xl`  | 24  | 1.5    | 24                       | `h2` from 1080 px; admin `h1`; a Criterion's band                        |
| `--fs-5xl`  | 26  | 1.625  | 26                       | Big card headings (`.big h2`, `.trialp h2`, `.statebox h2`)              |
| `--fs-6xl`  | 32  | 2      | 30, 32, 34               | Prices, big card headings on a computer                                  |
| `--fs-7xl`  | 40  | 2.5    | 40                       | A Module's band on Home; the streak number                               |
| `--fs-8xl`  | 44  | 2.75   | 44, 46                   | The running clock on Home, the Premium Period's days, big figures        |
| `--fs-9xl`  | 56  | 3.5    | 56                       | The stamp's number                                                       |

Fluid display sizes, for the few places that scale with the screen:

| Token         | Value                                       | Use                                                       |
| ------------- | ------------------------------------------- | --------------------------------------------------------- |
| `--fs-title`  | `clamp(1.75rem, 6vw, 2.5rem)` (28–40 px)    | `h1`, a page's title                                      |
| `--fs-hero`   | `clamp(1.875rem, 8vw, 3.375rem)` (30–54 px) | The sign-up panel's line; a start page's title (to 46 px) |
| `--fs-result` | `clamp(4.75rem, 22vw, 7rem)` (76–112 px)    | The Band Score stamp on a Result                          |
| `--fs-score`  | `clamp(4rem, 20vw, 6rem)` (64–96 px)        | A score in figures on an Express Result ("4 / 5")         |

### 3.3 Line height, weight and the rest

- Line heights: body 1.5; headings 1.12 (`--lh-tight`); a passage 1.72 and the Student's writing 1.7 (`--lh-read`); single-line numbers, buttons and badges 1.
- Headings (`h1`–`h3`) use `--display` at weight 600 with letter-spacing −0.01em. Buttons use `--display` 600 with +0.01em.
- Eyebrows: `--body` 700, `--fs-xs`, letter-spacing 0.09em, uppercase, `--ink-2`. Uppercase is used only for eyebrows, stamp labels, table heads and the Trial pill; never for a sentence.
- Numbers that line up (scores, the timer, counts, tables) use tabular figures (`font-variant-numeric: tabular-nums`).
- Passages and Writing are at one size, `--rs` = 18 px (`--fs-xl`); a passage's title is 1.4 × `--rs` in `--read` 600.
- Line length: a page's intro at most 56 characters wide; reading panes at most 680 px; the Writing brief at most 640 px.

---

## 4. Spacing

Exactly the prototype's scale (decision 126, story 266). The tokens sit at the top of `docs/design/prototype/v1.0.0/style.css`.

| Token       | rem   | px                    |
| ----------- | ----- | --------------------- |
| `--sp-half` | 0.125 | 2                     |
| `--sp-1`    | 0.25  | 4                     |
| `--sp-2`    | 0.5   | 8                     |
| `--sp-3`    | 0.75  | 12                    |
| `--sp-4`    | 1     | 16                    |
| `--sp-5`    | 1.25  | 20                    |
| `--sp-6`    | 1.5   | 24                    |
| `--sp-8`    | 2     | 32                    |
| `--sp-10`   | 2.5   | 40                    |
| `--sp-12`   | 3     | 48                    |
| `--sp-16`   | 4     | 64 (a clearance only) |

Rules:

- Every margin, padding and gap uses one of these (DS-2). Negative margins use `calc(-1 * var(--sp-*))`.
- The only exceptions: 1 px hairlines; and clearances over 48 px, such as the room left for the phone's bottom bar (the page's bottom padding of 110 px, the credit line's `--sp-6 + --sp-16 + --sp-2` plus the safe area), the Writing pane's 60 px foot, and the help button's 80 px lift above the bottom bar.
- Siblings are spaced with `gap` (DS-3). A stack is `display: grid; gap: var(--sp-4)` by default.
- Related things closer than unrelated ones. The usual steps: inside a control `--sp-2`; between a label and its field `--sp-2`; between fields `--sp-3`–`--sp-4`; inside a card `--sp-3`–`--sp-4`; between cards `--sp-3`–`--sp-4`; between sections `--sp-6` (Student) or `--sp-8` (admin).
- The page column: `--page-max` 1180 px, centred, with side padding `--page-pad` 16 px (28 px from 1080 px wide). Student and admin pages use the same column.
- In the application, Tailwind's spacing utilities already match: `0.5, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16` are exactly these steps (section 15). No other step and no arbitrary value (`p-[13px]`) is used.

---

## 5. Radius

One scale. Prototype radii between steps take the nearest step.

| Token       | px     | Takes | Use                                                                                       |
| ----------- | ------ | ----- | ----------------------------------------------------------------------------------------- |
| `--r-xs`    | 8      | 3–9   | Focus ring, highlights, tooltip, the tiny Module mark (7)                                 |
| `--r-sm`    | 12     | 10–13 | Test tools, the timer, strip squares, number boxes, admin buttons and fields, small cards |
| `--r-md`    | 16     | 14–16 | Buttons, fields, choices, notes, inner boxes                                              |
| `--r`       | 18     | 18    | A piece (the standard card)                                                               |
| `--r-lg`    | 24     | 20–24 | Big cards, dialogs, the Help panel, Settings menu                                         |
| `--r-xl`    | 28     | 26–30 | A Module section, the Result's hero, the big stamp                                        |
| `--r-pill`  | 999 px |       | Tags, badges, filter buttons, pills                                                       |
| `--r-round` | 50 %   |       | The profile mark, the Help button, tokens, switch knobs, circles in the mark              |

The admin side lowers the piece's radius to 12 px (`--r: var(--r-sm)` under the admin frame).

---

## 6. Depth: the edge and shadows

### 6.1 The edge (the pressable piece)

Solvix's depth is a **solid lower edge**, not a blur: `box-shadow: 0 var(--d) 0 var(--e)` with no blur, where `--e` is the piece's edge colour (`--edge`, `--brand-edge`, `--m-edge`, `--gold-edge`) and `--d` its depth. The piece keeps `margin-bottom: var(--d)` so the edge never overlaps what is below.

| Token   | px  | Use                                                                           |
| ------- | --- | ----------------------------------------------------------------------------- |
| `--d-1` | 2   | Tags with an edge, Tier badges, small chips, the notification tag             |
| `--d-2` | 3   | The bell, the Tier badge at the top, test tools, strip squares, admin buttons |
| `--d-3` | 4   | Small buttons, filters, choices, selects, the Help button                     |
| `--d-4` | 5   | Buttons, pieces (the default `--d`)                                           |
| `--d-5` | 6–8 | The sign-up board's shapes, dialogs (8)                                       |

States of a piece: **rest** `0 var(--d) 0 var(--e)`; **hover** (pointer devices only) lifted 2 px with the edge 2 px deeper; **pressed / chosen** sunk by `var(--d) − 1px` with a 1 px edge; **flat** (`.flat`) no edge.

### 6.2 Shadows

| Token                  | Value                                                             | Use                                                |
| ---------------------- | ----------------------------------------------------------------- | -------------------------------------------------- |
| `--shadow-pop`         | `0 5px 0 var(--edge), 0 20px 50px rgb(0 0 0 / .18)`               | The profile menu, the admin's More menu, pop-overs |
| `--shadow-dialog`      | `0 8px 0 var(--edge), 0 30px 80px rgb(0 0 0 / .3)`                | Dialogs, the Help panel on a computer              |
| `--shadow-sheet`       | `0 -10px 50px rgb(0 0 0 / .25)`                                   | Bottom sheets on a phone                           |
| `--shadow-toast`       | `0 10px 30px rgb(0 0 0 / .28)`                                    | The toast                                          |
| `--shadow-fab`         | `0 var(--d) 0 var(--brand-edge), 0 10px 24px rgb(29 26 57 / .22)` | The Help button                                    |
| `--shadow-inset`       | `inset 0 3px 0 var(--sunk)`                                       | Fields (a sunk top edge)                           |
| `--shadow-inset-track` | `inset 0 3px 0 rgb(0 0 0 / .06)`                                  | Switch tracks                                      |
| `--ring-field`         | `0 0 0 3px color-mix(in srgb, var(--brand) 30%, transparent)`     | A focused field's glow                             |

---

## 7. Breakpoints and layout

Mobile first: styles are written for 360–390 px and widened with `min-width` queries. The checker widths are 1440, 1024, 820, 390 and 360 px (DS-14).

| Token        | Width     | What changes there                                                                                                                                                               |
| ------------ | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--bp-xs`    | below 380 | The narrowest phones: the top bar tightens (logo 20 px, the Tier badge drops its chevron and mark)                                                                               |
| `--bp-sm`    | 480       | Above it: the top bar's full spacing, the theme switch at full size, dialog and form buttons stop sharing the width equally                                                      |
| `--bp-md`    | 700       | Two-column test grids, Results and notification rows widen, Progress filters in one row, admin bars on one line, the Help panel stops being a sheet, admin sheets become dialogs |
| `--bp-test`  | 760       | Inside a test: passage and questions side by side, Writing brief beside the answer, the theme switch appears in the test bar, test tools move into the bar                       |
| `--bp-lg`    | 820       | Start page, Tiers and Premium Request page go to columns                                                                                                                         |
| `--bp-xl`    | 900       | Sign-up: the panel beside the form; Results list in two columns                                                                                                                  |
| `--bp-2xl`   | 1000      | Home rows side by side, Settings menu on the left, Progress grid in two columns                                                                                                  |
| `--bp-nav`   | 1080      | The Student navigation moves from the bottom bar into the top bar; the Help button moves to the page's corner                                                                    |
| `--bp-admin` | 1100      | The admin frame: a side menu and a real table instead of a bottom bar and rows                                                                                                   |
| `--bp-wide`  | 1300      | The Student navigation centres in the top bar                                                                                                                                    |

Other queries in the prototype (360, 420, 520, 560, 620, 640) are local fixes for one component; a new screen uses the widths above. Container queries are used where a card's own width decides (Home's plan row: 640 and 760 px).

Layout rules: every grid column is `minmax(0, 1fr)` (so long words never force a sideways scroll); long text wraps with `overflow-wrap: anywhere`; single-line titles truncate with an ellipsis only where the full text is available elsewhere.

---

## 8. The Solvix mark

### 8.1 The shape

Four shapes in a 2 × 2 grid, in the four Module colours (decisions 116 and 119, story 45). Drawn on a 32 × 32 box, each shape 14 × 14 with a 2 px gap:

| Place        | Module                    | Shape                           |
| ------------ | ------------------------- | ------------------------------- |
| Top left     | Reading (`--reading`)     | rounded square, corner radius 5 |
| Top right    | Listening (`--listening`) | circle                          |
| Bottom left  | Writing (`--writing`)     | circle                          |
| Bottom right | Speaking (`--speaking`)   | rounded square, corner radius 5 |

Beside it, the word **Solvix** in `--display` 700, letter-spacing −0.01em, in `--ink`, the gap `--sp-2`. The shapes use the theme's Module colours, so the mark follows light and dark. The mark is a link to Home with the accessible name "Solvix home"; the SVG itself is `aria-hidden`.

### 8.2 Sizes

| Where                           | Mark  | Word                                 |
| ------------------------------- | ----- | ------------------------------------ |
| Student top bar                 | 30 px | 24 px                                |
| Student top bar, at most 480 px | 26 px | 22 px                                |
| Student top bar, below 380 px   | 24 px | 20 px                                |
| Admin top bar                   | 24 px | 20 px                                |
| Sign-up and log-in panel        | 30 px | 24 px, in `--paper` on the ink panel |

### 8.3 The admin form and the sign-up shapes

- **Admin.** The same mark and word followed by the word **Admin** in a small ink tag: `--body` 700, `--fs-2xs`, letter-spacing 0.09em, uppercase, padding `--sp-1` `--sp-2`, radius 7 px (`--r-xs`), `--ink` ground with `--paper` text. Accessible name "Solvix Admin". Used on the admin top bar and the admin log-in page.
- **The sign-up panel's shapes** (`.su-board`) match the mark (decision 119): four Module chips with their glyphs, Reading and Speaking as rounded squares, Listening and Writing as circles, each slightly rotated (`--rot`), dropping in one after another (11.1). 58 px on a phone, 84 px from 900 px.

---

## 9. Icons and drawn shapes

- **Interface icons** (`.ico`): 24 × 24 viewBox, stroke only, `stroke: currentColor`, stroke-width 2.4, round caps and joins, no fill. Drawn at 22 px by default; 18 px in rows, tools and the admin side; 14–16 px inside tags and badges; 26 px in the phone navigation. The set: home, tests, results, progress, premium, check, chevron, gear, cross, dash, lock, clock, list, arrow, back, flag, pause, token, ear, pen, info, up, warn, spark, mark (highlighter), volume, doc, bell. In the application use `lucide-react` icons that match these shapes and weight (stroke-width 2.4, rounded); a missing one is drawn to the same rules.
- **Module glyphs** (`.glyph`): 48 × 48 viewBox, one solid colour (`fill: currentColor`): the open book (Reading), the dot and arcs (Listening), the nib stroke (Writing), the speech bubble (Speaking), the four quarter-rounds (Full Mock and Solvix's own). Copy the paths from `docs/design/prototype/v1.0.0/app.js` (`GLYPHS`).
- **Tier marks**, same box: a gem (a square on its point) for rank 1, a crown for rank 2. Rank 0 has none on screen (2.6).
- **The Module chip** (`.chipm`): the glyph on its Module colour, ink glyph, 2 px `--m-edge` border and a 3 px edge. 48 px (radius 15), small 36 px (11), large 72 px (22). A "Coming soon" Module's chip is dashed and flat on its soft tint.
- **The big background shape**: a Module's glyph at 110–230 px, 14–28 % opacity, in a corner of a hero card, `pointer-events: none`. Decoration only.

---

## 10. Components

Each component is named as in the prototype (its CSS class in brackets) with its states. In the application each is one shared React component; screens use those components and never restyle them with raw values (DS-1).

### 10.1 Focus

The focus ring for everything: `outline: 3px solid var(--brand-ink); outline-offset: 3px; border-radius: 8px`, on `:focus-visible` only. In the navigation the ring is `--nav-active`; on the phone bottom bar its offset is −3 px so it is not clipped. Fields show their own focus (10.4) instead.

### 10.2 The piece (`.piece`, `.press`, `.lit`)

The base of every card and pressable thing: `--surface` ground, 2 px `--line` border, radius `--r`, padding `--sp-4`, the edge (6.1).

- Variants: **filled** (`.col`) in the Module context's colour with its edge and `--on-m` text; **soft** (`.soft`) on the soft tint with a mixed border; **flat** (`.flat`) without an edge.
- **Press** (`.press`) adds the press movement (11.1): hover lifts 2 px (pointer devices only), pressing sinks it to a 1 px edge in 0.06 s, release springs back in 0.34 s. `touch-action: manipulation`, no tap highlight.
- **Lit** (`.lit`): a soft light follows the pointer across the card (a 240 px radial white glow at 34 %; 12 % in dark), on pointer devices only. For Home's Module tiles, the next-mock cards and the "test left running" card (decision 137).

### 10.3 Buttons (`.btn`)

`--display` 600, `--fs-lg`, min-height 50 px, padding 0 `--sp-6`, radius 16 px, 2 px border, `--d-4` edge, icon 20 px with a `--sp-2` gap, no wrapping.

| Variant            | Ground / text / edge                                                   | Use                                                 |
| ------------------ | ---------------------------------------------------------------------- | --------------------------------------------------- |
| Primary (default)  | `--brand` / `--on-brand` / `--brand-edge`                              | The one main action of a screen or dialog           |
| Ghost              | `--surface` / `--ink` / `--edge`, `--line` border                      | The safe or secondary choice ("Not yet", "Cancel")  |
| Module (`.m`)      | `--m` / `--on-m` / `--m-edge`                                          | Starting a mock of that Module                      |
| Ink (`.ink`)       | `--ink` / `--paper` / ink darkened 40 % (`#8d8799` in dark)            | Admin primary actions; strong neutral actions       |
| Danger (`.danger`) | `--bad-soft` / `--bad` / `--bad`                                       | Destructive actions ("Delete my account", "Reject") |
| Small (`.sm`)      | 44 px high, padding `--sp-4`, `--fs-md`, radius 13 px, `--d-3`         | Rows, menus, secondary places                       |
| Wide (`.wide`)     | full width                                                             | Phone forms                                         |
| Link (`.link`)     | no box; `--brand-ink`, 600, underlined (offset 3 px), min-height 44 px | Inline actions                                      |

States: rest, hover (lift), pressed (sink), focus (ring), **disabled** (`[disabled]` or `aria-disabled`: opacity 0.55, `not-allowed`, no press), **busy** (the label says what is happening, such as "Sending…", and the button is disabled; no spinner animation inside a test).

### 10.4 Fields

- **Text field** (`.inp`): min-height 52 px, padding `--sp-3` `--sp-4`, radius 14→16 px (`--r-md`), 2 px `--line` border, `--surface`, `--shadow-inset`. Focus: border `--brand`, the inset turns `--brand-soft` and the `--ring-field` glow (no outline). Invalid (`aria-invalid="true"`): border `--bad`, with the error message below. Disabled (admin): `--sunk` with `--ink-2`.
- **Textarea**: as above, min-height 96 px, resizes vertically, line-height 1.5.
- **Label** (`.field label`): 600, 15 px (`--fs-md`), above the field with `--sp-2` gap. **Hint** (`.hint`): `--fs-sm`, `--ink-2`, under the label or field. **Error** (`.err`): `--bad`, `--fs-sm`, 600, with the field's `aria-describedby` pointing at it; the message says what to do.
- **Password** (`.pw`): a "Show" / "Hide" text button inside the field's right end (44 px high). The **password rule** (`.pwrule`): a short bar that fills in sun while too short and turns mint with the rule's words in `--ok` when met (the words say it; the colour only repeats it).
- **Select** (`.sel`): a pressable box, min-height 48 px, radius 14 px, `--d-3` edge, 600. When chosen (`.has`): sunk, `--m-edge` border on `--m-soft` (violet in a test, 2.5).
- **File** (`.file`): a dashed `--edge` box on `--sunk`, min-height 60 px, the native picker's button styled as a small ghost button. Says the accepted kinds and the size limit in its hint.
- **Choice cards** (`.opt`, the Tier choice on the Premium Request page): a pressable face; checked: sunk, `--m-edge` border, `--m-soft`, and a tick in `--m-ink` (a shape, not just colour).
- **Chips to choose from** (`.hp-chip`, the Help panel's "what is it about"): pill, 44 px, 2 px border with a 2 px edge; checked: `--brand` border, `--brand-soft`, `--brand-ink`, and a leading tick.
- **Switch** (`.sw`, `role="switch"`): a 58 × 34 track (`--sunk`, `--line` border, inset), a 26 px knob that slides 24 px in 0.3 s with the spring. On: track `--speaking-soft` with `--speaking-edge`, knob mint; the word beside it ("On" / "Off") says the state. Disabled: opacity 0.7.

### 10.5 Tabs and segmented controls (`.seg`)

A row of buttons in a sunk well (radius 15 px, `--sunk`, 2 px border, padding `--sp-1`); each button 44 px high, `--fs-md` 600, `--ink-2`. Selected (`aria-selected="true"` with `role="tab"`, or `aria-pressed="true"` for a toggle group): `--surface` ground, `--ink`, `--line` border, a 2 px edge. Scrolls sideways (hidden scrollbar) if it cannot fit. Used for: the test's Passage / Questions switch on a phone, a Writing task's tabs, a Result's "Your answer / Model Answer", Progress's periods.

The admin's form (`.ax-seg`): radius 12 px, buttons 40→44 px, selected has an `--ink` border and a leading "✓ " (shape and colour).

### 10.6 Cards

- **Card** (`.card`): `--surface`, 2 px `--line`, radius 22→24 px (`--r-lg`), padding `--sp-5` `--sp-4`, grid with `--sp-4` gap; flat (no edge). The standard container for a Result's sections, Progress charts and Settings sections.
- **Big card** (`.big`): a filled Module piece for the main action of Home (the next mock, the test left running), padding `--sp-5` (`--sp-6` from 1000 px), the Module's big background shape, title `--fs-5xl` (32 px from 1000 px).
- **Module section** (`.msec`): a Module's group on the Tests page: radius `--r-xl`, `--m-soft` ground, a border of `--m` mixed 40 %.
- **Test card** (`.tcard`): a pressable piece, min-height 104 px, title `--fs-2xl`, meta line with 16 px icons in `--ink-2`, an arrow at the top right in `--m-ink`, the "New" or "Taken" tag (10.12).
- **Row** (`.rrow`, `.nrow`, `.tkrow`, `.next`): a piece laid out as mark, text, end (score chip or chevron), min-height 76 px for notifications.
- **Stat** (`.stat`): a small box (radius 14 px, 2 px `--line`) with a figure in `--display` 600 `--fs-3xl` and a label in `--fs-xs` 600 `--ink-2`.
- **Note** (`.ax-note`, `.reqsign`, `.st-why`): an icon and text on a soft status ground with a border of the status colour mixed 45 %; the icon carries the status's colour, the text stays `--ink`.

### 10.7 Dialogs and bottom sheets

- **Dialog** (`dialog.dlg`): a native modal `<dialog>` (DS-18). `--surface`, 2 px `--line`, radius 24 px, padding `--sp-6` `--sp-5` `--sp-5`, width `min(440px, 100vw − 32px)`, `--shadow-dialog`, backdrop `--shade`. Head: the title (`h2`) and a 44 px close button (cross, "Close") at the top right. Body: a stack with `--sp-2` gap.
- **Its buttons** sit **in one row of two equal columns, the safe choice first** (left) and the main action second (right): "Not yet" (ghost) and "Start the test" (primary); "Cancel" and "Delete" (danger). Labels may wrap to two lines rather than shrink. Only below 360 px do they stack, with the main action on top.
- **Start confirmation** (decision 127): "Start the test now?", the timer's length, that it cannot be paused, and the Monthly Allowance it uses; "Not yet" and "Start the test".
- **The Partner Code pop-up** (`.code-ask`): a dialog 460 px wide, shown once after the account is created, "Did a Consultancy send you?" with the code field, "Skip for now" (safe, first) and the main action.
- **Bottom sheet on a phone**: the Help panel (`dialog.hp`) and admin sheets (`dialog.ax-sheet`). Below 700 px: docked to the bottom edge, full width, radius 22 px on the top corners only, no bottom border, max-height 86–90 dvh, scrolls inside, padding adds the safe area, `--shadow-sheet`. From 700 px the Help panel becomes a 420 px panel above the Help button (bottom right, `--shadow-dialog`, a lighter backdrop `rgb(29 26 57 / .18)`), and an admin sheet becomes a normal dialog. The admin's More menu (13.2) opens as a short sheet just above the bottom bar on a phone, by the thumb.
- **Admin dialog** (`dialog.ax-dlg`): radius 16 px, width `min(520px, 100vw − 24px)` (700 px when `.wide`), scrolls inside up to `100dvh − 24px`; buttons at the right end of the footer (safe first), sharing the width equally below 560 px; an error box (`--bad-soft`, icon and words) above the buttons when the action failed.

### 10.8 The toast (`.ax-toast`)

A short message after an action that leaves the person where they are ("Reply sent. … sees it in My tickets and Notifications."). One at a time, centred at the bottom above the bottom bar, max 560 px: `--ink` ground, `--paper` text, 600 `--fs-md`, radius 12 px, `--shadow-toast`, an 18 px icon (tick for done, "i" for information, cross for a failure) before the text. It rises 10 px and fades in over 0.28 s with `--ease` and goes after 4.2 s. It sits in a `role="status"` `aria-live="polite"` region. It never carries the only copy of something the person must act on; an error that needs action stays on the page.

On the Student side a small confirmation is said in place instead (a "Saved" line beside the form, a done state in the Help panel); the toast is the admin side's.

### 10.9 The timer and the saving sign

- **Timer** (`.timer`): in the test bar, min-height 44 px, padding 0 `--sp-4`, radius 12 px, `--sunk`, 2 px `--line`, a clock icon and the time in `--display` 600 (`--fs-2xl`; 22 px from 760 px), tabular figures. The time comes from the server (ADR 0004); the browser only counts down between updates.
  - Last five minutes (`data-u="five"`): `--warn-soft` ground, `--writing-edge` border, `--warn` text, and the words "5 min left" beside the time.
  - Last minute (`data-u="one"`): `--ink` ground and border, `--paper` text, the words "Last minute", and a slow pulse (opacity to 0.55 and back over 1 s), the one animation besides the saving sign allowed in a test. (Not red: no red in a running test, 2.5.)
  - Listening (decision 247): the same box shows only the step, the part's name in the small upper-case words (`em`) and its time left ("PART 2 4:12"), then "CHECK 0:30" in each checking time. It has no five-minute or last-minute look; the checking step under it says the time left to submit.
- **Saving sign** (`.saved`): `--fs-sm` 600 with a 15 px icon, beside the test's title. `role="status"`. At first "Answers save as you go" in `--ink-2`; after each save "Saved" with a tick in `--ink`, fading in over 0.5 s (`.flash`). If a save fails, a short line with the warn icon in `--warn` says it will try again (the wording is the Attempt ticket's). (Not green, 2.5.)

### 10.10 Inside a test: the question strip, questions and tools

- **The frame** (`.test`): fills the screen, rows: bar, body, foot. No site navigation, no Help button, no credit line.
- **Test bar** (`.t-bar`): `--surface`, a 2 px `--line` bottom border; the Module glyph and title (truncated), the saving sign, the tools, the timer. On a phone it wraps into two rows (tools full width); from 760 px one row.
- **Tools** (`.tbtn`): 44 px, radius 12 px, 2 px border, a 3 px edge, `--fs-md` 600. Pressed (`aria-pressed="true"`, such as the highlighter): `--mark` ground with `--writing-edge` border, sunk.
- **Question** (`.q`): number box (34 px, radius 11 px, `--sunk`), the prompt (600), a 44 px flag button at the end, the answer area below.
- **Flag** (`.flagb`): an outline flag in `--ink-2`; flagged (`aria-pressed="true"`): a filled flag in `--warn` on `--warn-soft` with a `--writing-edge` border, and its label says "Flag question 7 to come back to" and its pressed state is announced. (Not red, 2.5.)
- **Choice** (`.choice`): a pressable face, min-height 48 px, radius 14 px, a 4 px edge, a radio circle drawn before the text. Chosen: sunk 4 px with no edge, `--brand-edge` border, `--brand-soft` ground, 600, the radio filled with a `--brand-ink` dot. Focus: the ring on the face.
- **A choice of three** (`.tfng`, True / False / Not given and the like): three equal columns, centred text, no radio; chosen adds a tick in `--brand-ink`.
- **Gap** (`.gap`): an inline field 150 px wide, 44 px high, radius 11 px, inset; filled (`.has`): `--brand-edge` border on `--brand-soft`. Focus: a 3 px violet glow.
- **Heading list** (`.hlist`): a sunk box listing the headings; a heading already used is struck through in `--ink-2` with a small tag of the paragraph it went to.
- **Passage** (`.passage`): `--read` at `--rs` with line-height 1.72; paragraph letters in `--body` 700 `--m-ink` in a 26 px column; highlights (`mark`) in `--mark`, removable by pressing.
- **Panes**: on a phone the passage and the questions are two panes switched by the `.seg` tabs; from 760 px they sit side by side, the questions pane on `--surface` with a 2 px left border. Each pane scrolls on its own (`overscroll-behavior: contain`) and fades at its bottom edge while there is more (12.5).
- **The question strip** (`.strip`, in the foot): one 44 px square per question (radius 12 px, 2 px `--line`, `--surface`, number in `--display` 700 `--ink-2`), scrolling sideways with no scrollbar; Previous / Next and Submit beside it. **Answered** (`.ans`): `--brand` ground and border, `--on-brand` number, and a short bar under the number (a shape, not just colour). **Flagged** (`.flg`): a 16 px corner fold at the top right in `--writing`. **Current**: `aria-current="true"` with a 2 px `--ink` outline. Each square's label says its state ("Question 7, answered, flagged").
- **Listening player** (`.player`): above the questions on `--m-soft`; title with the glyph, Play (the recording plays once, without pause, rewind or skip: story 99), a progress track (16 px, `--m-edge` border, `--m` fill), volume (a range with `accent-color: --listening-edge`), three still bars beside "Playing" (no bouncing). **Since 16 December 2026 (decisions 208, 213 and 215):** the sound check and the start step are a page of their own, with no questions; the start step is a short list (`.notice`) that says how the test runs: it starts on the press, cannot be paused, keeps playing if the Student leaves, gives 30 seconds to check after each part (and names the number of parts when there are several), and ends by itself. After each part the player shows that part's checking time in place of the track: the title "Part 1 has finished", the line "You have 30 seconds to check your answers." (a `status`, said once) and the seconds left ("Part 2 starts in 24 seconds.", 600, tabular figures); it is never a dialog and has no button, so the answers stay in reach and the wait cannot be skipped. After the last part the title is "The recording has finished" with "Half a minute is left to check your answers." and the time left to submit. A part's questions and its numbers in the strip show only once that part has started; the pane scrolls to a part that has just started without taking focus, and a `status` for screen readers says "Part 2 has started. Its questions are on the screen." **Decision 218:** while the recording plays, and in a checking time, the player is one slim bar (`data-slim`): "Playing · Part 2 of 4", the track, the time and the volume on one line (three short lines below 760 px), with 8 px above and below. **Decision 221:** a playing video part shows at the left of the bar (200 px; 120 px below 760 px), with the bar as two short lines beside it (**decision 225:** the part at the left and the time at the right on the first line, the track under them, with or without a video; **decision 224:** no "waiting" badge, a "Connection error" message after 8 seconds held up); **decision 222:** there is no volume control anywhere, the sound is always at its loudest; no button hides it (YouTube's rules). The line "It cannot be paused or replayed" is not in the bar.
- **Writing** (`.w-task`): the brief (`--read` at `--rs`) above the answer on a phone (at most 46 dvh, can fold), beside it from 760 px. The answer box: `--read` at `--rs`, line-height 1.7, radius 16 px, inset; focus border `--m-edge` (violet). The word count (`.w-count`): "<n> of at least <min> words", a thin meter and a tag: "<k> to go" (neutral tag) until the minimum, then "✓ Minimum reached" (the tick is the shape). In a running test the tag stays neutral (`--sunk`, `--ink`), not green, and a message under it is `--ink-2` with the warn icon, not red.
- **A picture that can be enlarged** (a Diagram, a Writing Task 1 picture; owner, 8 December 2026, decision 196): the picture in its raised box at most `--picture-max` wide, with a small icon button, drawn 32 px inside a 44 px target (the enlarge arrows, named "Open larger" or "Enlarge the picture", its name also its tip) in the picture's top right corner. Enlarged, the dialog fills the screen less a 12 px margin (the whole screen on a phone), the picture fitted on `--sunk`; a press on it zooms to twice the width, to be scrolled or pinched, and another fits it again. Nothing moves (11.4).

### 10.11 Progress and score displays

- **The stamp** (`.stamp`): the Band Score as a rubber stamp: the number in `--display` 700 (`--fs-9xl`; `--fs-result` on a Result's hero), a label under it in `--fs-2xs` 700 uppercase with 0.08em spacing ("est. band" or "estimate", DS-7), on `--m` with a 3 px `--m-edge` border and a 5 px edge, rotated −6°, a dashed inner line at 45 % of `--on-m`. Small (`.sm`): number 24 px. Wrapped (`.wrapped`, locked): dashed, on the soft tint, the number at 45 % opacity.
- **Score in figures** (`.bigscore`): "4 / 5" on an Express Result, `--fs-score`, the "/ 5" part at 0.36 em in `--ink-2`.
- **Pips** (`.pips`): the row of question boxes on an Express Result (2.5), 40 px, radius 13 px.
- **Meter** (`.meter`): a 14 px track (`--sunk`, 2 px `--line`, radius 10 px) with a fill in `--m` and an `--m-edge` end; the band of nine (`.nine`, 18 px) shows faint divisions for each band. The figure is always written beside it.
- **Score chip** (`.scorechip`): the score on a Results row, `--display` 700 17 px, on `--sunk`.
- **Criterion box** (`.crit-item`): one of a Writing task's four Criteria (decision 135): the name, the band (`--fs-4xl`), a nine-band meter, the counted facts as chips (`.facts li`: pills on `--sunk`), and on the higher Tier what went well (tick in `--ok`), what went wrong (warn icon in `--warn`) and a quote from the Student's answer (`--read` italic on `--sunk` with a 4 px `--m` left rule and a small uppercase label). Two per row from 700 px, one on a phone.
- **The Monthly Allowance** (`.allow`): per kind of mock, the words "3 of 8 left" and the tokens: one coin per mock (22 px, violet with an edge and a shine; used: a dashed empty ring). Above 12 or so a single bar (`.allow-bar`): the filled part is what is left, with faint lines between single mocks.
- **Premium Period days** (`.tokens.days`): one small token per day (`--day-token`, 15 px; also the Trial's days on Home), used days dashed; the number of days left in `--fs-8xl` beside them.
- **Progress track** (`.track`): numbered steps joined by a 4 px line (a Premium Request's journey): done (mint, tick), doing (sun, a slow bob), refused (`--bad-soft`, cross), to come (dashed). Each step has its words.
- **Goal stones** (`.stones`): bands 4 to 9 in half steps as eleven stones: reached stones filled violet, the gap to the target outlined in `--brand-ink`, the target stone with a 3 px ink border and a gold flag, the current band pinned with an ink label. The words above say the target and the days to the exam.
- **Target chip** (`.target-chip`): beside "Hello, <name>" on Home: a target mark and "Target band 7.0" in `--brand` (decision 141). Not shown when no target is set.
- **Retake comparison** (`.retake-cmp`): "You improved: 3 of 5 last time, 5 of 5 now" on `--speaking-soft` when better (an up arrow and the words), on `--sunk` otherwise.

### 10.12 Badges, tags and pills

| Badge                                              | Look                                                                                                             | Words and shape                                                                                                                                                                               |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tier badge** (`.tbadge`)                         | 2.6; pill, `--fs-sm` 700, `--d-1` edge                                                                           | The Tier's name (from Settings); a gem (rank 1) or crown (rank 2); rank 0 the name only                                                                                                       |
| **Tier badge at the top** (`.tierchip.tbadge`)     | the same as a pressable link, 40–44 px high, `--d-2` edge, with a chevron                                        | Opens the Tiers page; its label says "Your Tier: Plus, … See Tiers" (decision 83)                                                                                                             |
| **Trial** (`.trialmark`)                           | a dashed pill, `--fs-2xs` 700 uppercase, `--surface` with ink                                                    | The word "Trial" beside the Tier's name; on the gold or violet badge it sits on white at 92 % with ink                                                                                        |
| **New** (on a Test, `.tag.new`)                    | `--brand-soft`, `--brand-ink`, `--brand` border                                                                  | "New"                                                                                                                                                                                         |
| **Taken** (on a Test, `.tag.done`)                 | `--speaking-soft`, `--speaking-ink`, `--speaking-edge` border, a 12 px tick                                      | "Taken", then the last score (and "best …" when taken more than once)                                                                                                                         |
| **Support ticket status** (`.stb`)                 | pill, `--fs-xs` 600, 1.5 px border in the text colour, a 13 px drawn shape                                       | **Open**: `--brand-ink` on `--brand-soft` with an open circle; **In progress**: `--warn` on `--warn-soft` with a half-filled circle; **Resolved**: `--ok` on `--ok-soft` with a ticked circle |
| **Coming soon** (`.tag.later`)                     | transparent, a 1.5 px dashed `--ink-2` border, `--ink-2`                                                         | "Coming soon" (decision 130)                                                                                                                                                                  |
| **Notification "New"** (`.nnew`)                   | `--nav-active` ground, `--surface` text, a 7 px dot                                                              | "New"                                                                                                                                                                                         |
| **Status tags** (`.tag.ok`, `.bad`, `.warn`, `.m`) | the soft ground and the strong text of the status, no border, an icon 14 px                                      | Always a word: "Approved", "Not approved", "Waiting for approval", "Marking in progress", "Taking longer than usual"                                                                          |
| **Admin status** (`.ax-st`)                        | one small pill style on every admin page: `--fs-xs`, the soft ground of its kind, a border of its colour at 30 % | A word and an icon                                                                                                                                                                            |

A general tag (`.tag`): pill, padding `--sp-1` `--sp-3`, `--body` 600 `--fs-xs`, `--sunk` ground, `--ink-2`, 1.5 px `--line` border.

### 10.13 Locked items (`.wrapped-piece`, `.lockp`, `.locknote`)

A thing the Student's Tier does not include is shown **wrapped like a present**, desirable rather than forbidden: the Module's soft tint with a dotted pattern of the Module colour at 24 %, a vertical ribbon in `--m` near the right edge and a bow over it (the bow hops on hover, pointer devices only), the text kept in `--ink`. A lock note (`.locknote`) says what opens it: a 15 px lock and words in `--m-ink` such as "With Plus" (the Tier name from Settings). A locked thing is a link to the Tiers page, never a dead end. A locked stamp is `.stamp.wrapped`. An Express Mock Result is never locked (nothing on it is wrapped).

### 10.14 The navigation (Student)

- **Items**: Home, Tests, Results, Progress (story 42), each an icon and a label. No Premium tab (decision 83).
- **Below 1080 px: the bottom bar** (`.nav`): fixed to the bottom, four equal columns, `--surface` with a 2 px `--line` top border, padding with the safe area; each item min-height 54 px, icon 26 px over a 12–12.5 px label (600, `--ink-2`), radius 14 px.
- **From 1080 px: in the top bar**, after the Solvix mark (from 1300 px centred): each item a row of icon (22 px) and label (15–15.5 px), 48 px high.
- **The selected tab** (`aria-current="page"`): a **maroon outline**, never a fill (decision 79): a 2 px `--nav-active` outline pill (radius 14 px), the label in `--nav-active` 700 and underlined (2 px, offset 3 px), the icon stroked in `--nav-active` with a 24 % fill, and a small hop of the icon (11.1). The outline is **one marker that slides** from the old tab to the new one (11.3).
- Hover (pointer devices): the label turns `--nav-active` with a faint maroon outline at 35 %.

### 10.15 The top bar (Student)

`.top`: in the page column, min-height 64 px (76 px from 1080 px), the mark at the left, then at the right in this order: the **Tier badge** (10.12), the **bell** (10.16), the **theme switch** (10.18), the **profile mark**. The profile mark (`.me`): a 44 px ink circle with the Student's initials, opening a small menu (`--shadow-pop`, 280 px) with the name, email, Consultancy and exam date, then Settings, My tickets and Log out (decision 132: no Tier, no days left). The menu closes on Escape and on a press outside.

### 10.16 The bell and the notification list

- **Bell** (`.bell`): a 44 px pressable square (radius 14 px, `--d-2` edge) linking to Notifications; the unread count sits on its corner (22 px pill, `--nav-active`, `--surface` text, 2 px `--paper` ring, "9+" above nine), and is absent at zero. Its label says "Notifications, 3 unread". On the Notifications page it is sunk with a maroon outline.
- **Notification row** (`.nrow`): mark (the kind's Module or status chip), the time, the title (`--display` 600 17 px) and a line of text (`--fs-md`, `--ink-2`), a chevron. **Unread**: raised, a 7 px left border in the kind's edge colour, the "New" tag, a heavier title and the text in `--ink`. **Read**: flat, dashed border, the mark only an outline of its colour, title 500. "Mark all as read" is disabled (sunk, 0.55) when there is nothing unread.
- **Nothing to show** (`.nnone`): a dashed piece with a large bell drawing gently bobbing (off with less motion), a heading and one kind line.

### 10.17 Loading shapes and empty states

- **The Solvix loader** (a page's `loading.tsx`; owner, 7 December 2026): the mark at 64 px in the middle of the screen, with no words since decision 212 (the reload splash alone keeps the words "Getting it ready…", `--ink-2`, bold; owner, 8 December 2026), a `status` named "Loading". A page opened from inside Solvix shows the loader at once, with no wait; switching a tab or a filter (the Module tabs of Tests, Results and the Question Bank, its State and Test Kind selects and its pages) shows the loader on `--paper` over the section below the tabs only, the mark near the section's top, while the new page is on its way; the header and the tabs stay (owner, 8 December 2026, decisions 192 and 194; was: the whole page covered; before that, loading shapes first, the loader after 1 s). A whole load or reload shows the loader over the page on `--paper` for 2 s (hidden from screen readers, letting presses through). Its four shapes follow each other round the corners clockwise (the corner chase): each slides to the next corner and rests, one round in 4 s on `cubic-bezier(0.65, 0, 0.35, 1)`, each starting from its own corner; on the way each shape turns smoothly into the shape and colour of the corner it reaches (rounded square top left and bottom right, circle at the others, in the Reading, Listening, Speaking and Writing colours), so at every rest the mark is whole. The logo in the top bar does the same while the pointer is on it. With less motion: still.
- **Loading shape** (`.skel`), for a part of a page: a bar 16 px high, radius 10 px, 2 px `--line` border, a gradient from `--sunk` through the Module's soft tint and back, shimmering across in 1.6 s, linear, repeating. Shaped like the content coming (lines of the width of text, a box the size of a card). With less motion: still, no shimmer. Never a blank screen or a lone spinner; a whole page shows the Solvix loader instead (decision 192).
- **Being prepared** (`.prep`, a Writing Result's Marking): a dashed stamp outline (150 × 118, rotated −6°) with three dots that bob one after another, the words "Marking in progress" and a list of steps, the current one pulsing. Delayed: the warn tag "Taking longer than usual" with a clock. The Result never waits on it to show the rest.
- **Empty state** (`.pg-none`, `.nnone`, `.ax-empty`): a sunk or dashed box, a short heading, one line that says why it is empty and what to do, and the action as a button where there is one ("Start an Express Mock").
- **Not found** (`.nf`): centred in at least 70 dvh, the four Module chips (as on the sign-up panel), "This piece is missing", one kind line ("There is no page at this address. …") and a primary button home (story 264).
- **Something went wrong**: the same shape as Not found, a short safe message that says what to do next, and "Try again" plus a way home. No error details, codes or stack traces on screen.

### 10.18 The light and dark switch (`.themesw`)

A 64 × 36 track (58 px wide at 480 px and below) on `--sunk` with an inset, a drawn sun at the left and a moon at the right (17 px, `--ink-2`), and a 28 px knob. **Light**: the knob is sun-coloured (`--writing` with its edge) over the sun, which turns ink. **Dark**: the knob slides 28 px right, as slowly as the ripple (0.9 s on its curve), the track with no outline, (24 px on a small phone) and turns violet over the moon. It is a `button` with `aria-pressed` (true in dark) and the label "Switch to dark theme" / "Switch to light theme", inside a 44 px target. Pressing it slides the knob and spreads the new theme as a ripple from it (11.5).

Where it sits: the Student top bar; the admin top bar; inside a test only from 760 px (in the test bar); in Settings › Appearance with the Animations switch (story 22). Never on the sign-up and log-in pages (decision 117). Until the person chooses, the theme follows the device (`prefers-color-scheme`); the choice is remembered (for a Student on their account; before login in the browser).

### 10.19 The Help button and "Report a problem"

- **Help button** (`.help-fab`): a 56 px violet circle (60 px from 1080 px) with a question-mark drawing, `--brand-edge` border, `--shadow-fab`, at the bottom right: `--sp-4` from the right and 80 px above the bottom (clear of the bottom bar, plus the safe area) on a phone; `--sp-6` from the corner from 1080 px. On every Student screen except a running test and the sign-up and log-in pages (story 165). Label "Get help or report a problem" (`aria-haspopup="dialog"`). Not printed.
- **"Report a problem"** (`dialog.hp`): a bottom sheet on a phone, a 420 px panel above the button from 700 px (10.7). A heading and close button; "What is it about?" as chips (10.4); "What happened?" (textarea); an optional screenshot (file field, its kinds and limit in the hint); "Cancel" and "Send" at the end (safe first; equal widths at 480 px and below). The page, Test, question and device go with it unseen (the form does not list them). Sent: a mint circle with a tick and "Sent. Ticket <id> is open. We will reply here and in your Notifications." (`role="status"`), with "Close" and "See my tickets".
- **My tickets and a ticket**: rows with the ticket's number, title, last message (two lines on a phone) and status pill; a ticket's conversation as bubbles: the Student's at the right on `--brand-soft`, Solvix Support's at the left on `--surface` (never an Admin's name, decision 132), events centred as small lines ("Marked in progress · 3 Dec"). A resolved ticket starts with a `--ok-soft` note and offers "It is fixed" and "Reopen".

### 10.20 Filters (`.fbtn`, `.pfilters`, Module filters)

- **Module filters**: a sideways-scrolling row of pills (44 px, 2 px border, `--d-3` edge, `--body` 600 15 px): All, Reading, Listening, Writing (and Speaking when it comes), each with its glyph in `--m-ink`. Selected (`aria-pressed="true"`): filled in `--m` with `--on-m`, sunk to a 1 px edge. Used on Tests (decision 121), Results (decision 131) and Progress.
- **Progress filters** (`.pfilters`): sticky at the top under the page head, on `--paper` with a 2 px bottom border: the Module filters, then two selects (period, kind) and a line saying what is set with a "Clear" link. On a phone the selects share one row.
- **Admin filter bar** (`.ax-bar`): status tabs (`.ax-seg`) at the left, a search field and selects at the right, in one row from 700 px; full width rows on a phone. Labels for the selects are visually hidden but present.

### 10.21 Charts (Progress)

- Drawn as SVG in the card's width (`.pchart`); text in `--body`: values 12.5 px 700 in `--ink`, small labels 11.5 px 500 in `--ink-2`.
- **Axes**: `--ink-2`, 1.5 px. **Grid**: `--line`, 1.5 px (major) and 1 px dotted 2/4 (minor). **Target band**: a dashed ink line (7/5) with an ink label ("Target 7.0") in `--paper` text.
- **Series**: one per Module, in `--c-reading`, `--c-listening`, `--c-writing` (2.7): lines 3.5 px with round joins; points with a 1.5 px ink outline and a 44 px invisible hit area; bars with rounded tops. Each Module's series also differs by its point shape (the Module's glyph or a distinct marker), so a series is never told apart by colour alone.
- **Legend** (`.legend`): above the chart: a 14 px swatch with a 1.5 px ink border and the Module's name, 14 px 600.
- **Interaction**: points and bars are focusable; hover or focus shows a tooltip (`.tip`: `--ink` ground, `--paper` text, 13 px 600, radius 10 px) with the value in words, and outlines the point in `--brand-ink`. The chart box scrolls sideways on a narrow phone rather than squashing (no scrollbar; it fades at its edge).
- **Text summary**: under every chart, one sentence in `--fs-sm` `--ink-2` saying what it shows ("Reading went from 5.5 to 6.5 in six weeks").
- **Table view**: every chart card has "Show as a table" / "Show as a chart" (`.tbtn`, `aria-pressed`); the table (`.tbl`) has a header row on `--sunk`, row headers, 1.5 px `--line` borders and tabular figures.
- Movement: lines draw in (1.1 s), bars grow up one after another (0.7 s, 60 ms apart); nothing with less motion.

### 10.22 The banner shown once

A decided Premium Request (approved or refused), a Trial that has ended and similar news show **one banner, once**, on the first of Home or the Tiers page the Student sees (`.reqsign.once`): a soft ground with a border of its kind (approved `--ok-soft`; waiting `--warn-soft`; Trial ended `--brand-soft`, a kind line, not a warning), an icon, the text, a link to act ("See your Tiers") and a 44 px close button ("Dismiss"). After it is seen or dismissed it does not come back; the news stays in Notifications.

### 10.23 The credit line

On the Student **Home** and **Settings** pages only, always the last thing on the page and at the bottom of the screen when the page is short (decision 138, story 275): a dashed `--line` top rule; at the left "© <year> Solvix. All rights reserved.", at the right "A product of **Rudraksha Labs**" (13 px `--ink-2`; the name 700 in `--ink`); centred below 640 px; above the bottom bar below 1080 px. The name is still: no typing, no caret, no moving colour (decision 144).

### 10.24 Pairs of a name and a value (`.kv`), tables (`.tbl`)

`.kv`: a two-column grid, the name in `--ink-2`, the value 600 and wrapping anywhere. `.tbl`: 100 % wide, collapsed 1.5 px `--line` borders, padding `--sp-2` `--sp-3`, heads 700 on `--sunk`.

---

## 11. Movement

The motion follows the owner's reference for feel (decision 58: lively, polished, never slow), with Solvix's own primitives. Movement says where something came from or that something happened; it never makes anyone wait (story 261).

### 11.1 The primitives

Four primitives cover almost everything. A new movement uses one of these.

| Primitive    | What it does                                                                                                                                                                                          | Keyframes / property                                                        | Duration                                                                                                    | Easing                                                                | Where it may be used                                                                                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Entrance** | A thing appears by rising 16 px and growing from 94 % while fading in; siblings follow each other 55 ms apart (`--i`)                                                                                 | `pop`                                                                       | 0.55 s (0.45 s for small notes)                                                                             | `--spring`                                                            | Cards and rows when a page opens (Home, Tests, Results, Progress, Tiers, Notifications); a note that appears after an action. At most about eight staggered items; the rest appear with the last |
| **Reveal**   | A result arrives: the stamp lands (from 2.6× and −22°, settling to its tilt) with a ring spreading from it; tokens and pips pop in like coins; Result rows slide in 14 px; numbers count up; confetti | `stamp` + `ring`, `coin`, `tickin`, count-up, confetti                      | stamp 0.7 s after 0.35 s; ring 0.7 s; coin 0.45 s, 28–140 ms apart; rows 0.4 s, 70 ms apart; count-up 1.1 s | `--ease` (stamp, rows), `--spring` (coins), ease-out cubic (count-up) | A Result's hero and rows; the Monthly Allowance tokens; Goal stones; a Premium Request's done steps; the sign-up shapes (`drop`, 0.7 s, 90 ms apart)                                             |
| **Fill**     | A measure fills from zero to its value                                                                                                                                                                | `grow` / `barfill` (scaleX), `growy` (scaleY), `drawln` (a line drawing in) | meters 1 s, 110 ms apart after 0.6 s; allowance bar 0.7 s; bars 0.7 s, 60 ms apart; lines 1.1 s             | `--ease` (`--spring` for the allowance bar)                           | Meters on a Result, the allowance bar, chart bars and lines, the password rule's bar (0.3 s)                                                                                                     |
| **Press**    | A piece sinks under the finger and springs back; a chosen answer seats into place                                                                                                                     | transform and box-shadow; `seat`                                            | down 0.06 s; back 0.34 s; seat 0.28 s; hover lift 0.34 s                                                    | `--spring`                                                            | Every pressable piece, button, filter, choice and switch                                                                                                                                         |

Small helpers built from them: **hop** (an icon jumps once, 0.55 s spring: the selected tab's icon, the bow and badges on hover), **bob** (a gentle up-and-down loop for "waiting" things: the Premium Request's current step, the empty bell, the Marking dots), **pulse** (opacity 1 → 0.55 → 1: the timer's last minute, the Marking step in progress), **shimmer** (loading shapes), **fade** (0.5 s: the "Saved" sign).

### 11.2 Tokens

| Token          | Value                                                                                |
| -------------- | ------------------------------------------------------------------------------------ |
| `--spring`     | `cubic-bezier(.34, 1.56, .64, 1)` (overshoots, then settles: presses, pops, coins)   |
| `--ease`       | `cubic-bezier(.2, .8, .2, 1)` (fast out, gentle end: stamps, fills, rows, the toast) |
| `--ease-slide` | `cubic-bezier(.3, .9, .3, 1)` (the navigation and Settings markers)                  |
| `--dur-press`  | 0.06 s (down)                                                                        |
| `--dur-quick`  | 0.2 s (colour changes, borders)                                                      |
| `--dur-slide`  | 0.3 s (markers, switches)                                                            |
| `--dur-spring` | 0.34 s (press back, hover, theme knob)                                               |
| `--dur-pop`    | 0.55 s (entrances, hop)                                                              |
| `--dur-reveal` | 0.7 s (stamp, fills)                                                                 |
| `--dur-long`   | 1.1 s (count-up, line drawing)                                                       |
| `--stagger`    | 55 ms (entrances)                                                                    |

Rules: nothing a person waits for lasts more than 0.7 s before it can be used; a button works the moment it is visible (entrances never block input); the Result's content is in the page from the start and the reveal only decorates it (with motion off it is simply there); confetti is drawn on a canvas that takes no input and removes itself.

### 11.3 The tab markers

- **Navigation** (`.nav-mark`): one outlined maroon pill (2 px `--nav-active`, radius 14 px) behind the tabs. When the screen changes it slides from the old tab's place to the new one's (transform and width, `--dur-slide` with `--ease-slide`) while the two labels cross-fade: the old one fades from maroon to quiet, the new one from quiet to maroon (0.26 s, after 0.08 s), and the new icon hops when the marker arrives. On first load it is placed without moving. It is re-placed (without moving) when the window is resized or the fonts load.
- **Settings sections** (`.st-mark`, from 1000 px): the same marker (radius 12 px) slides between the sections of the menu on the left (decision 139). On a phone Settings is a list, then one section with "Back to Settings" (no marker).
- **Admin menu** (`.ax-marker`): the same idea in the admin side menu and its bottom bar (radius 10 px, `--ease`).

### 11.4 Inside a running test

**A running test has no animation** (story 262, DS-11). Not allowed in a test: entrances, reveals, fills, hover lifts, lights under the pointer, hops, bobs, confetti, the theme ripple, the navigation marker. Allowed: the **timer** (its countdown and the last minute's pulse), the **saving sign** (its fade), and the **press** response of the control the Student is touching (a choice sinking into place as it is chosen, a tool or button sinking under the finger): it is feedback to the Student's own action, starts only from it, and ends within 0.34 s. With less motion even that is instant.

### 11.5 The theme switch

Pressing the switch (decisions 80 and 140, story 46):

1. The knob slides to the other side (`--dur-spring`, `--spring`) and changes colour (0.2 s).
2. The new theme spreads as a **ripple**: a circle growing from the knob's centre to the screen's farthest corner, no further, so its edge is seen moving throughout (0.9 s, `--dur-theme`, easing in and out with `--ease-theme`, `cubic-bezier(.45, 0, .25, 1)`; owner, 6 December 2026), using a view transition (the old page stays underneath, the new one is revealed inside the circle). The switch itself is drawn above the ripple so its knob is seen travelling.
3. **No flicker**: for the moment of the switch every colour transition on the page is paused (only the knob moves), and turned back on two frames after the theme has settled; the page is not redrawn, only its theme attribute changes. A second press during a ripple waits for the first.
4. **No ripple** inside a running test, with less motion, with Animations off, or where view transitions are not supported: the theme simply changes at once.

### 11.6 The credit line does not move

"Rudraksha Labs" is plain, still text: no typing, no caret, no colour animation (decision 144, replacing the typing of decision 138).

### 11.7 Less motion

Movement is off when the device asks for it (`prefers-reduced-motion: reduce`) **or** the Student turns Animations off in Settings › Appearance (story 22): set `data-motion="off"` on `<html>` and every animation and transition is disabled (`animation: none; transition: none` on everything), smooth scrolling is off, count-ups show their final number, confetti is not drawn, the ripple does not run, the markers jump. Every state must look complete without movement, so nothing is ever hidden waiting for an animation to show it. Re-drawing the same screen (a filter change) does not replay entrances (`.still`).

---

## 12. Phone rules

Most Students use only a phone (design brief). Each screen is designed at 390 px first, checked at 360 px, then widened.

1. **Thumb reach.** The main navigation is at the bottom (below 1080 px); the main action of a screen sits in the lower half or in a bar at the bottom where it is a long form or a test (Submit and Next in the test's foot); the Help button is bottom right; menus open as sheets from the bottom (the admin's More, the Help panel).
2. **The bottom bar** (Student: Home, Tests, Results, Progress; 10.14) is fixed, honours the safe area (`env(safe-area-inset-bottom)`), and every page leaves room for it (110 px at the bottom of the page). It is not shown in a running test, on the sign-up and log-in pages, or in full-screen admin tasks.
3. **The Help button** sits above the bottom bar (80 px up plus the safe area), never over the bar's items, and never covers a page's last action (the page's bottom clearance allows for both).
4. **Top bar on a phone**: the mark, then the Tier badge, the bell, the theme switch and the profile mark in one row down to 360 px; below 380 px the badge drops its chevron; on a Trial, below 480 px, it drops its mark and chevron to keep the word "Trial" and the row on one line (as the prototype does; ticket 14 found the profile mark pushed off a 390 px screen otherwise).
5. **Scrollbars** (DS-19): the phone's own overlay indicator; sideways rows of controls set `scrollbar-width: none`.
6. **How a pane shows there is more**: a scrolling pane in a test (the passage, the questions, the Writing brief) **fades at its bottom edge** over 56 px while there is more below (a mask), and stops fading at the end. Sideways rows (filters, the question strip, tabs, wide tables, chart boxes) let the next item show half at the edge, and wide admin tables fade at the right over 44 px (`.more-x`). Never an arrow that moves on its own.
7. **No sideways page scroll**, ever. Sideways scrolling is allowed only inside a row that is clearly a row (filters, the strip, a table, a chart).
8. **Designed, not shrunk**: one column, with full-width primary buttons in forms; dialogs keep two buttons in one row down to 360 px; tables become lists of rows (admin); a test's passage and questions become two panes with a switch; a Writing brief folds above the answer; Settings becomes a list of sections.
9. **Targets of 44 px at least** (DS-15), with 8 px (`--sp-2`) at least between neighbouring targets.
10. **Text at 16 px** in fields, so phones do not zoom on focus.

---

## 13. The admin area

The admin side is the same family (tokens, type, the mark, the pressable piece, light and dark with its own theme switch) but **plainer and denser, with far less colour**: a tool used all day (the prototype's `admin.css` and `admin-calm.css`, the latter winning).

### 13.1 The frame

- Its own area: Students and Admins never share a screen. Everything sits under the admin frame (`.adm`), which sets: `--d` 3 px, `--r` 12 px, body text 15 px (`--fs-md`) with line-height 1.45, `h1` 24 px, `h2` 18 px, `h3` 15.5→16 px, icons 18 px with stroke 2.2.
- **Top bar** (`.ax-top`): sticky, 56 px, `--surface` with a 2 px bottom border: the admin mark (8.3), then the theme switch and the Admin's menu (initials in a 34 px ink circle and the name; Log out).
- **Menu**: from 1100 px a 244 px side column (sticky, `--surface`, a 2 px right border) with the sections as rows (42→44 px), counts at the right end (`.ax-count`: an ink pill with paper figures); below 1100 px a fixed bottom bar of five items (Overview, Requests, Students, Question Bank, More), with counts on their corner, and "More" opening the rest as a sheet. The selected item: maroon text and the sliding maroon outline (11.3).
- **Content** (`.ax-main`): the same centred page column as the Student side; sections spaced `--sp-8`; inside them `--sp-3`.
- A "Skip to content" link appears on focus at the top left.

### 13.2 The calmer treatment

- **One level of box.** Cards have a 1.5 px border and no edge; anything inside a card is a plain row separated by 1.5 px hairlines, never a box in a box.
- **One status style.** Status is always the small `.ax-st` pill (a word and an icon on its soft ground); Tier badges are the quiet `.ax-tier` (2.6).
- **Colour is rare.** Neutral grounds; the primary action is `.btn.ink`; violet only for links and the focus ring; Module colours only in the small Module mark (`.ax-mod`, 24 px beside a fact, or 44 px large beside a page's title or a two-line choice). The Student side's Module chip is never used here.
- **The page head**: the title, one line of explanation (`--fs-md`, at most 70 characters wide), and the main action at the top right.
- **Filters and search in one bar** above a list (10.20); a count line under it ("12 Students, 3 waiting").
- **Secondary actions in a "More" menu** (`.ax-moremenu`): a pop-over list of 44 px rows (`--shadow-pop`, radius 12 px), dangerous ones in `--bad`; on a phone a short sheet just above the bottom bar.
- **Tables** (`.ax-table`): from 1100 px a real table in a bordered box: heads 12.5 px uppercase with 0.05em spacing on `--sunk`, rows with 1.5 px hairlines, a whole row clickable where it opens a record (hover `--sunk`), actions at the right end. Below 1100 px each row becomes a plain block: the name first, then the facts as label-and-value lines, or a single line of facts for Students and the Question Bank.
- **Overview** (decision 128): the seven figures in a row (`.ov-figs`: 2 per row on a phone, 4 from 700 px, 7 from 1100 px; a figure that needs attention has an ink border), then "Needs you today", at most six rows, each with an icon, what it is and one button. Nothing else.
- **Dialogs** (`.ax-dlg`, 10.7), **toasts** (10.8), **notes** (`.ax-note` with ok, warn and bad kinds).
- **Fields** a little smaller: 46 px high on a phone, radius 10 px (`--r-sm`), 15.5 px text (16 px on a phone, 12.10).
- **Targets stay 44 px** on the admin side at every width (DS-15); the density comes from smaller type, thinner borders, less padding and fewer boxes, not from smaller targets.
- **Support** (`.as-split`): the list of tickets beside the open ticket from 1100 px (5 : 7), one at a time below; the conversation with the Student's messages at the left and the Admins' at the right on `--sunk`; the Admin's name is recorded but the Student sees "Solvix Support".
- **The Test form** (`.tf-*`): one box per question group with a 4 px ink left rule, questions as rows inside it, explanations and `whyNot` reasons folded under a disclosure.

---

## 14. Checking a screen

Before a screen ticket is done, check against this document:

- Tokens only (DS-1): no raw colour, size, radius, shadow or duration in its components. A search for `#`, `rgb(`, `px` and arbitrary Tailwind values (`[`…`]`) in the changed components finds none outside the token file.
- Light and dark; 1440, 1024, 820, 390 and 360 px; no sideways page scroll; 44 px targets.
- Keyboard: every control reachable in order, focus visible, dialogs trap focus and close with Escape.
- Less motion: everything visible and complete with `prefers-reduced-motion: reduce` and with Animations off.
- Inside a test: no animation other than the timer, the saving sign and the press; no green or red.
- Status never by colour alone; every Band Score called an estimate; glossary words; sentence case.
- Compare with the named prototype screen in a browser (`docs/design/prototype/v1.0.0/index.html#/<screen>`) at the same widths and states.

---

## 15. In the application

The application (`solvix-app/`) is Next.js with Tailwind CSS v4 and shadcn/ui components. The design system lives there as follows:

- **One token file.** All tokens in this document are CSS custom properties in `src/app/globals.css` (`:root` for light, the dark selector for dark), and exposed to Tailwind through `@theme` so that utilities use them (`bg-paper`, `text-ink-2`, `border-line`, `rounded-piece`, `shadow-dialog`, `font-display`, `text-fs-lg`…). shadcn's own variables (`--background`, `--primary`, `--ring`…) are pointed at Solvix's tokens, never left at their defaults.
- **Dark**: one attribute or class on `<html>` set before first paint from the remembered choice or the device's setting (no flash of the wrong theme), and forced light on the always-light pages.
- **Spacing**: Tailwind's default spacing step is 0.25 rem, so its utilities `0.5, 1, 2, 3, 4, 5, 6, 8, 10, 12` are exactly `--sp-half` … `--sp-12` (and `16` the 64 px clearance). Other steps (`7`, `9`, `11`, `14`…) and arbitrary values are not used. The prototype's `--sp-*` names may also be defined as aliases.
- **Fonts**: `next/font/google` for Fredoka, Albert Sans and Literata, as the `--display`, `--body` and `--read` variables.
- **Components**: each component in section 10 is one shared component (under `src/components/`), built on shadcn/Radix primitives where one fits (dialog, tabs, switch, popover, toast) and styled only with tokens. Screens compose them.
- **Motion**: the primitives in section 11 as CSS keyframes and utility classes in the same token file, plus small hooks for the count-up, the markers, the ripple and the typing; a single `data-motion` attribute on `<html>` (from the device and the Student's Animations setting) turns them off.
- **Icons**: `lucide-react` at stroke-width 2.4 for the interface; the Module glyphs, Tier marks and the Solvix mark as small SVG components copied from the prototype's paths.

---

## 16. Where this differs from the prototype

Each of these follows the ticket, the spec or the Definition of Done where the prototype did otherwise. Screen tickets build this document's version.

| #   | The prototype                                                                | This document                                                                                              | Why                                                                                                           |
| --- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 1   | An answered square on the question strip is ink                              | Violet (`--brand`), with its under-bar                                                                     | Ticket 03 and story 272: an answered question on the strip is Solvix violet                                   |
| 2   | A flagged question uses red (`--bad`) and a coral corner on the strip        | `--warn` on `--warn-soft` and a sun corner, with its label and pressed state                               | Story 272: no green or red anywhere in a running test                                                         |
| 3   | The saving sign turns green when saved                                       | "Saved" with a tick in `--ink`                                                                             | The same                                                                                                      |
| 4   | The timer's last minute is red                                               | Ink ground with "Last minute" (still pulsing)                                                              | The same                                                                                                      |
| 5   | A Writing answer's word count turns green when the minimum is met, red below | Words say it, in `--ink` / `--ink-2` with an icon                                                          | The same                                                                                                      |
| 6   | Admin buttons, fields, tabs and icon buttons are 34–40 px high from 1100 px  | 44 px at every width                                                                                       | Definition of Done: touch targets of at least 44 px; DS-15                                                    |
| 7   | About thirty font sizes and twenty radii                                     | One type scale (3.2) and one radius scale (5); in-between values take the nearest step                     | Ticket 03: one type scale, a radius scale                                                                     |
| 8   | The admin Tier badge chooses its colour by the Tier's id (`plus`, `max`)     | By rank                                                                                                    | ADR 0003, DS-9: Tier names and ids are Settings                                                               |
| 9   | The admin Tier badge shows a dot for Basic                                   | No mark for rank 0                                                                                         | Decision 87, story 43                                                                                         |
| 10  | The answer choices' "seat" is described as play inside a test                | Kept only as the press response to the Student's own touch, ending within 0.34 s, instant with less motion | Story 262 and the Definition of Done: no animation in a running test other than the timer and the saving sign |
| 11  | Chart series differ by colour only                                           | Each Module's series also has its own point shape                                                          | DS-4: never by colour alone                                                                                   |

These differences are small on screen; the owner may see them in the first screen tickets (09, 20) and say if any should go back to the prototype's way.
