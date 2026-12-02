# Architecture decisions

Decisions that are hard to reverse, surprising without context, and the result of a real trade-off. Read all of them before any ticket. Every product decision, including the smaller ones, is in [`../decisions.md`](../decisions.md).

| ADR                                                                           | Decision                                                                                                                                           |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| [0001](0001-one-nextjs-application.md)                                        | One Next.js application, no separate backend                                                                                                       |
| [0002](0002-shared-vps-behind-cloudflare-tunnel.md)                           | Hosted on the CRM's VPS behind a Cloudflare Tunnel, with its own database                                                                          |
| [0003](0003-tier-rules-are-settings-not-code.md)                              | Tier rules, and the Trial, are Settings in the database, never code (revised 2 December 2026)                                                      |
| [0004](0004-the-server-holds-the-clock.md)                                    | The server holds the clock for every Attempt                                                                                                       |
| [0005](0005-listening-from-youtube-or-uploaded-audio.md)                      | Listening recordings play from uploaded audio files or unlisted YouTube videos (revised 2 December 2026)                                           |
| [0006](0006-ai-provider-behind-one-port-with-deterministic-double-marking.md) | The AI Provider sits behind one port, and Writing is marked deterministically and twice (revised 2 December 2026; the Marking Check is superseded) |
| [0007](0007-payment-outside-the-platform.md)                                  | Payment happens outside the platform, through Premium Requests                                                                                     |
| [0008](0008-background-jobs-in-postgresql.md)                                 | Background jobs run from a queue in PostgreSQL                                                                                                     |
| [0009](0009-one-standard-test-format-for-import-and-form.md)                  | One Standard Test Format, defined in `docs/solvix-test-format/README.md`, behind both folder import and the entry form (revised 2 December 2026)   |
| [0010](0010-strict-code-rules-checked-at-every-commit.md)                     | Strict code rules (types, validation at every entry point, small functions, test first), checked at every commit and in CI                         |
