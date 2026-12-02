# Background jobs run from a queue in PostgreSQL

Status: accepted, 2026-12-01

Marking can take from seconds to a minute and the AI Provider can fail or limit how fast we call it. Work like this must not run inside a page request. We use pg-boss, a job queue that keeps its jobs in the PostgreSQL database we already have, run by a worker process started from the application's own image. No Redis or other service is added to a small server.

## Consequences

- Submitting a test saves the answers and returns at once; Marking follows as a job that is retried on failure and paced to the provider's limits.
- The same queue submits Attempts whose deadline has passed, sends emails, and ends Premium Periods.
- A job must be safe to run twice, because a retried job may have partly run before.
