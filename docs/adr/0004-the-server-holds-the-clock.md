# The server holds the clock for every Attempt

Status: accepted, 2026-12-01

A test's timer starts when the Student starts and never pauses, and at zero the test is submitted with whatever has been answered. A timer kept in the browser can be stopped by closing the page or changing the device's clock. So the server records when each Attempt started and its length, and the deadline is worked out from those two values only. The browser shows a countdown from the server's time.

## Consequences

- Answers are saved to the server as the Student works. A save after the deadline (plus a short allowance for a slow connection) is refused.
- An Attempt whose deadline has passed is submitted by the server itself, by a background job, whether or not the Student's page is still open.
- A Student has at most one Attempt in progress, and returning to it shows the time that is really left.
- The Monthly Allowance is used when an Attempt starts, not when it is submitted.
