# The spelling dictionary

`dictionary.json` holds the words of SCOWL (Spell Checker Oriented Word Lists), size 50, as
packaged in Debian's `wamerican` 2020.12.07: every word without an apostrophe, in lower case, once.
Solvix checks a Writing answer's spelling against it (ticket 31); British spellings are accepted
by fixed rules in `spelling.ts`.

The licence, as SCOWL requires it to appear with every copy:

> The collective work is Copyright 2000-2011 by Kevin Atkinson as well as any of the copyrights
> mentioned below:
>
> Copyright 2000-2011 by Kevin Atkinson
>
> Permission to use, copy, modify, distribute and sell these word lists, the associated scripts,
> the output created from the scripts, and its documentation for any purpose is hereby granted
> without fee, provided that the above copyright notice appears in all copies and that both that
> copyright notice and this permission notice appear in supporting documentation. Kevin Atkinson
> makes no representations about the suitability of this array for any purpose. It is provided
> "as is" without express or implied warranty.

The parts SCOWL is built from (Moby Words II, placed in the public domain; 12Dicts and ENABLE by
Alan Beale; Brian Kelk's UK English word list) carry their own notices in SCOWL's README.
