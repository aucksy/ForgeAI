# Critic review

Fresh goldfish-critic, 27 December 2026: ready after these points. The points came through the main chat, with its decision on each one.

| # | Point | Answer in the plan |
|---|---|---|
| 1 | The sign-in words (L4) and the saved copy (L5) are too big for the Standard lane | Taken. They moved to `bring-back-slow-line`, lane Full. This change has no sign-in rule and changes no saved data |
| 2 | A read that began just before "Not now" can bring the card back | Taken. "Not now" raises `asked` first (D2); the test starts the read first and taps second (2.1) |
| 3 | "3 workouts brought back" can stand under "Sign in again" | Taken. A good `bringBack` clears the mark (D2); scenario "the workouts came back", task 2.6 |
| 4 | An empty record on Android still trusts React Native's old answer | Taken. The first page opens (D1 c); scenario "a new screen with no link" |
| 5 | The negative test for "no link" is green on the old code | Taken. It now gives `path: STALE_START` and is red on the old code (1.1) |
| 6 | The quick rounds can start before the older link has opened | Taken. Each round waits for that link's own log line, up to 30 seconds, and then notes the time (D1 e) |
| 7 | Five good rounds prove little for a rare fault | Taken. The test of the start code is named as the real proof (1.2); the old build runs the same rounds one time and its count is written down (1.6) |
| 8 | How the fake page loses and gets focus was not said | Taken. Task 2.1 names the fake and its two calls |
| 9 | The ninth writer had no task | Taken. `qa-backup.tsx` is in 2.3 |
| 10 | A hook under the early returns of the Settings card breaks | Taken. The `useEffect` stands above lines 66 and 67 (D2, 2.5) |
| 11 | The map file was broken | Repaired already in c899072c9; only the check stays (3.1) |
| 12 | No phone proof that "Backup and restore" changes while it is open | Taken. Task 2.8 on Android, 2.10 on iPhone; with `after`, `lost=0` keeps the stand-in account |

## Review of the code (task 4.1): a fresh helper that built nothing, 27 Dec 2026. Verdict: SAVE: yes, no must-fix

| # | Find | Answer |
|---|---|---|
| 1 | allOrNothing.test.ts is red on the base (keepUnitOfThisPhone, R-1340) | Not from this change. Repaired in the next version, 005fd26a6 |
| 2 | On Android a link with a raw space counted as "no link" | Taken. The record of the screen goes on as it is; only an empty one opens the first page |
| 3 | Each plain start wrote a line in the log that says "a link was taken" | Taken. A start with no link on both sides writes nothing |
| 4 | iPhone, steps with `after=25`: iOS can ask its question later than the shared step looks | Stays. The question comes for the first link of a kind, and earlier links of this flow use it up; the quiet step waits up to 45 s, longer than the mark. The try-out of ios-r942 shows it |
