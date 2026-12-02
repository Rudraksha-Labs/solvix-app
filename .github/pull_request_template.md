<!--
Title: type(scope): summary, e.g. feat(attempts): save each answer (checked by pr-title).
Branch from dev, merge into dev with "Squash and merge". Release dev -> main with a merge commit.
-->

#### What ticket is this?

<!-- work/<date>-<name>/issues/NN-<slug>.md, and the problem it solves. -->

#### What changed?

-

#### How to verify it?

<!-- What you ran, and which pages to open. -->

#### Checklist

- [ ] Tests written first (red, then green); refusals tested (wrong types, missing and unknown
      fields, over-long values, injection-shaped strings)
- [ ] `pnpm check`, `pnpm test` and `pnpm build` pass; no rule disabled; `--no-verify` never used
- [ ] Every entry point goes through `src/lib/entry` with a strict Zod schema
- [ ] Words follow the glossary; Settings, not code, for Tier rules (ADR 0003)
- [ ] No secret, answer, proof, name or email in code, logs or anything sent to the browser
- [ ] Checked at 1440, 1024, 820, 390 and 360 px, light and dark (screens only)
