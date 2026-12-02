# Payment happens outside the platform, through Premium Requests

Status: accepted, 2026-12-01

Solvix takes no money itself. A Student pays by the means shown on the Premium Request page, then sends a Premium Request with their chosen Tier (Plus or Max, or an Upgrade to Max for the difference in price) and a picture of the proof. An Admin approves it, which starts a Premium Period (one month by default). This avoids a payment gateway and its fees, contracts and failure handling while the product is young, and matches how the owner's customers already pay.

## Consequences

- Premium is never granted without an Admin's action, so a Student may wait. The Student sees "waiting for approval" and is emailed when it is decided.
- Proofs of payment are private files, visible only to Admins and the Student who sent them.
- Premium is modelled as a Premium Period with a start and an end, not as a flag, so that an online payment could later create the same thing an Admin creates today.
