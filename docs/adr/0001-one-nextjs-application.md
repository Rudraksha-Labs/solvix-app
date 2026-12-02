# One Next.js application, no separate backend

Status: accepted, 2026-12-01

Solvix is one product with one database and no per-office separation, unlike the consultancy CRM, which needed Django for its schema-per-office design. We build Solvix as a single Next.js application (TypeScript) that serves the pages and runs all server logic, with its own PostgreSQL database. One codebase and one container keep a one-person team fast and fit the small shared server.

## Considered options

- **Next.js with a Django backend, as in the CRM.** Rejected: two repositories, two deploys and an internal API to keep in step, for no benefit here.
- **One Next.js application.** Chosen.

## Consequences

- Server logic lives in domain modules that pages and route handlers call. Pages never talk to the database directly, so the logic can be tested without a browser and moved behind an API later if a second client (a phone app) ever needs one.
- Slow work (Marking, emails, sweeping finished Attempts) runs in a worker process started from the same image (ADR 0008), not inside a page request.
