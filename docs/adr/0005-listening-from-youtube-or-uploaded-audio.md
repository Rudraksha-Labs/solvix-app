# Listening recordings play from uploaded audio files or unlisted YouTube videos

Status: accepted, 2026-12-01; revised 2026-12-02 (decision 93: an uploaded audio file is an equal choice, no longer a second option).

A Listening recording is either an audio file uploaded with the Test and stored in Solvix's own Cloudflare R2 storage, or an unlisted video on Solvix's own YouTube channel embedded in the page. Both are equal choices, made part by part, and one Test may mix them. The owner may prepare Listening material as audio files, which needs nothing uploaded anywhere first; a YouTube video costs nothing to serve. Either way the player's controls are hidden so a recording cannot be paused, rewound or replayed once started.

## Considered options

- **Unlisted YouTube videos only.** The first plan's usual way. Widened: a Test should not depend on YouTube, and audio files are the simplest material to prepare.
- **Audio files in R2 with our own player, or unlisted YouTube videos, as equal choices.** Chosen.

## Consequences

- An audio file is played by an audio element with no controls; a video by YouTube's embedded player with controls, keyboard and related videos switched off, under a cover that takes every click. Both report their position to the server so a reload never goes back. Since decision 209 (16 December 2026) a reload does not go back and does not wait either: the recording keeps going by the clock, so a page opened again carries on from where the recording is now.
- Audio files go straight between the browser and R2 through short-lived signed addresses and do not pass through the server.
- A YouTube recording cannot be fully locked: a determined Student can find the video and replay it. In a mock they only cheat themselves; we accept this. An audio file is reachable only through a short-lived address.
- The YouTube channel must be our own with adverts off, or an advert could interrupt a timed test.
- If a video is removed or made private, or an audio file is missing, that Test cannot be taken. The admin area checks every Listening Test's recordings daily.
- A browser may only start sound after the Student presses a button, so every Listening test begins with a "Start the recording" step.
