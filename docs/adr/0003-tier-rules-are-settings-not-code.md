# Tier rules are Settings in the database, never code

Status: accepted, 2026-12-01; revised 2026-12-02 (decisions 81 and 89 to 91: the Tiers are named Basic, Plus and Max, and the Trial is a Setting too); revised 2026-12-10 (decision 201: the AI Provider may be set by the server's environment)

The owner wants to change the Tiers' names (Basic, Plus and Max to start with), Monthly Allowances, what each Tier includes, prices, payment instructions and the Trial (which Tier a Consultancy's student is given when their Consultancy Link is approved, and for how many days) at any time from the admin panel, with effect in production at once, and to choose the final numbers only just before launch. So every such value is a Setting stored in the database and read by the server on each decision. No Tier name, allowance, price, Tier feature or Trial value is written into code, and no deployment is needed to change one.

## Consequences

- One module answers every question of the form "may this Student do this, what does their Result include, and what may they be offered (a request, an Upgrade and its amount, Renew)?" from the Student's Tier and the Settings. Screens and other modules ask it and never read Tier rules themselves.
- A Student's Tier at a moment is the Tier of the Premium Period covering it, else the Trial's Tier while a Trial runs, else Basic. During a Trial the Trial Tier's rules apply through the same module.
- A changed Setting applies to the next decision. It never changes a Result that already exists, an Attempt already started, or a Trial already running.
- Every change to a Setting is recorded with who made it and when.
- The AI Provider is a Setting, with one exception (decision 201, 10 December 2026): when the server's environment gives PROVIDER and API_KEY (and, if wanted, MODEL, TEMPERATURE and CALLS_PER_MINUTE), Marking uses those and not the Setting, and Settings shows them read only, the key by its last four characters. Without them the Setting decides, as before. Each provider has a suggested model and calls a minute, in code, which the form fills in and the environment falls back to; the API key never has a default.
