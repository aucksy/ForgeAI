## Owner summary
**What changes:** when Google or a browser company says "busy" for a pop-up, the server asks one more time, 1 second later. Today that pop-up is lost, and the member sees it only when the app looks by itself (about every 15 minutes) or when the owner opens the panel.
**Two small things with it:** the page that turns on browser alerts stops waiting after 5 seconds when HQ hangs; one old line in What's new said the opposite of the truth (the gym asks for the workout report, not the member).
**Cost:** nothing. It goes live with the next gym panel and the next HQ update.

## Mentor view
Good and small. A longer trouble (minutes) needs a waiting list in the database; the app's own look covers that case, so I do not build it.

## Why
Audit D-43 (FN-B-run-server-hq-gate-workers-a-01, FN-B-run-server-database-3-a-02), B-42 (FN-A8-server-panel-worker-3-07), C-70 (FN-A5-server-database-2-3-02).

## Root cause
The answer "try again later" was counted as failed, and nothing tried again. The tests looked at the name of the answer, not at what happens after it.

## What Changes
- Only for the answers 429 and 5xx. A call that hung gets no second try: it may have arrived, and a second one would make a second sound.
- Never more calls than the free plan allows; the first try of every phone comes first.

| Who sees what | |
|---|---|
| Member | the pop-up comes, 1 second later |
| Owner, staff | the browser alert comes, 1 second later |
| Owner who turns on alerts while HQ hangs | "could not be reached" after 5 seconds, not an endless wait |

| Other side | |
|---|---|
| HQ | "failed" counts only what failed two times |

## Impact
`deploy/hq/push.js`, `panelPush.js`, `webpush.js`, `deploy/panel/webKey.js`, one line in `whatsNew.ts`. Still works: dead addresses are deleted, a refused key stops the run, a silent phone company holds nobody up.
