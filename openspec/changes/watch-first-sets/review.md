# Review: watch-first-sets

Reviewer: goldfish-critic, 23 Dec 2026, round 1, 16 finds. Decisions by the coordinator, answers by the planning helper, 23 Dec 2026. Each find was checked in the code of origin/main 1e7f7b7cb first, and in the watch apps v0.71.0, v0.81.0 and v0.86.0. All 16 are right. Nothing was built or run. Round 2 read the plan after these repairs.

## Round 1

The task numbers are those of the plan in three parts.

| # | Size | Find | Answer | Where changed |
|---|---|---|---|---|
| 1 | Blocker | The plan rests on a "Complete set" button on the "Rest over" card that is gone since 30 Oct 2026 | Right, our reason was false. The open row now travels in `done`, the key that exists; `rowOpen` and `openRows` are gone. Every reader of the row on the watch was read (table in design.md section 1): none shows a button or says "Saved" wrongly. The logging code is the same in 0.81.0, 0.86.0 and on main, so these watch apps log a first set without an update. One limit found: 0.71.0 to 0.80.0 do not ask for the weight, so the phone checks it | design.md 1, 2; N12, L24, L25, L26, L29; tasks 1.2, 2.1, 3.1, 2.2, 2.5 |
| 2 | Blocker | A card older than 60 minutes: several sets collapse into one (the 2 minutes in the answer became 45 seconds in round 2, find 1) | Right. (a) The list of sets works for 3 hours. The 60 minutes were made for a stray tap on a card that was forgotten for days (C5-11); no reason forbids 3 hours, and an idle hour in between is paused and ended by today's code. (b) For the rest the first waiting Done stays; a second one within 2 minutes corrects its numbers and keeps its time; a later one is not saved | design.md 1, 2 (`place`); F12, F13, F14; tasks 2.3, 2.7 |
| 3 | Fix | Done goes grey when the workout is sent a second time | Gone with `rowOpen`: `done` is in `lastArgs`, `resendWorkout` and `settingsChanged` already. Scenario and tests added | L28; tasks 3.2, 2.5, 2.7 |
| 4 | Fix | A late Done without `log` comes from the watch too | Right. It is saved from `req.values`. Round 2, find 3 took away the comparison with the phone's hint. This changes three R-764 cases, whose late Done carried numbers | design.md 3; K6, K8; L6 in proposal.md; tasks 1.2, 1.4 |
| 5 | Fix | "Not saved" empties the boxes | Right. The sent numbers come back as his own edit (`LogUi.sentSet`) | design.md 2; F9; task 3.3 |
| 6 | Fix | Phone app closed: no "Next" line, and the phone card asks for reps | Right. `goal` and the card text are made from the same copied numbers. The words come from the app as a form (`setWordsForm`), so Kotlin holds no second copy of the rule | design.md 2; F11; tasks 1.3, 2.2 |
| 7 | Fix | A test case that cannot happen; the REPLACES rule | Right. A machine with no weight: "Set weight and reps first". "Set weight first" is tested with typed reps. The rule is dropped | tasks 2.2, 1.6, 2.6, 3.4 |
| 8 | Fix | "Already waiting" cannot be tested in a JVM test | Right. It is a pure function in `OfflinePlan` | tasks 2.1, 2.3 |
| 9 | Fix | The picture test turns the crown too early | Right. 1,000 ms after the item, only on a bright screen, one more push when it was dim | task 3.7 |
| 10 | Note | A set unticked on the phone cannot be logged again on the watch | Taken: a new plan that names the row removes its `taken` mark | F15; task 2.4 |
| 11 | Note | Copied reps can differ from what the open app offers | The sentence is corrected: the copy knows no Target, and he logs what he sees | design.md 2 |
| 12 | Note | A waiting set is thrown away when the workout is not read back | Taken: `peekPendingDone`, and a set with `log` waits | design.md 3; K9; tasks 1.5, 2.5 |
| 13 | Note | "Rest over" can leave when he types numbers on the phone | Right, and PART 1's code (commit 032995a6e) compares the whole row text too. Now only the set key counts | N19; task 3.2 |
| 14 | Note | After a phone app update the watch shows a plain grey Done | Said in F12 and in design.md: the watch holds the old item until the phone app opens | F12; design.md 2 |
| 15 | Note | How to make the shared path file | Written by hand from the table in design.md section 6, and proven from both sides by pure tests that print the real JSON. The task says that the first run is a try-out and what to do with a difference | design.md 6; tasks 1.2, 2.1, 3.1 |
| 16 | Note | Three wordings | "Open row" is defined by what a tick cannot save. The first `now = ...` line stays. A locked watch in the test is a fault of the test: the flow opens day 1 of the free month first | design.md head and 4; tasks 3.5, 2.7 |

## Round 2

Reviewer: goldfish-critic, 23 Dec 2026, 1 blocker, 5 fixes, 3 notes. Decisions by the main manager, answers by the planning helper, 23 Dec 2026. Each find was checked in the code of commit beaa44514. All 9 are right. Nothing was built or run.

| # | Size | Find | Answer | Where |
|---|---|---|---|---|
| 1 | Blocker | The 2-minute correction can write set 5's numbers over set 4 | Right. `FIX_MS` is 45 seconds. 40 seconds after the first Done is a correction, 90 seconds is not: then the watch shows "Not saved" and "Log this set on your phone", and his numbers stay in the boxes | design.md 1, 2 (`place`), 3b point 2, 8 F, H, K; F14; tasks 2.3, 2.7, 3.3 |
| 2 | Fix | A corrected number is dropped and the watch says "Saved" | Right. In the phone's list the numbers of the newest set are replaced within 45 seconds, the time stays, the rest does not start again, and the next set is sent again. An effort from the first Done stays when he picks none. Phone app open: nothing changes, as agreed. The watch shows the saved number then only when the next set takes it over: known limit 1 | design.md 1, 2 (`fixLog`, `corrected`), 3b point 1; F16, F17; L11 in proposal.md; tasks 1.6, 2.3 |
| 3 | Fix | A late plank with a Target is still "not saved" | Right. The late set is saved from `fillFromSignature(req.values)`. K6 is now only for a Done that carries no numbers. Within 10 minutes the old comparison stays: known limit 3 | design.md 1, 3, 3b point 3; K6, K8; L6 in proposal.md; tasks 1.2, 1.4 |
| 4 | Fix | The K9 guard also catches a finished workout | Right. The guard is only for runs from the read-back and from app-to-front. A live Done after Finish gives today's note. A Done that waited is let go in silence when another workout is open, so nothing old opens there | design.md 3; K9, K10; task 1.5 |
| 5 | Fix | A Done that cannot be saved can hold the only place | Right. `place` gives the new Done when the first one has no `log` or lacks a needed number, and the new one is complete. Only for the same set: a plank without `log` can be saved, so another set does not push it out | design.md 2 (`place`, `entryOf`); F18; task 2.3 |
| 6 | Fix | The first picture of the watch check shows the wrong words | Right. `eEmpty` also sets `wNeed = true` | design.md 8 L; task 3.7 |
| 7 | Note | N19 is in the code of PART 1 already | Right (`WatchState.setKey`). The edit is gone, the test stays as a guard. File references and names were read again on beaa44514: `d66TimedWork.test.ts` and `watchDiag.test.ts` are not in `test/tracker`, the "already taken" line must stay in `OfflineTick.kt` because a test reads it, and `R-824.json` names this change already | design.md head, 1, 2; tasks head, 1.7, 3.2 |
| 8 | Note | The lock for `forgetTaken` is not named | Right. The two locks, their order and the two lines in `ForgeRestModule.kt` stand in the design | design.md 2 "Two locks, one order", 8 G; task 2.4 |
| 9 | Note | F14 says that the phone's note stays | Right. The note goes after 10 minutes, the set waits up to 3 hours | F12, F14; design.md 2, 8 G |

## Finds from the round before the split (on `watch-and-phone-agree`) that belong here

| # | Find | Answer |
|---|---|---|
| 1 | A set with no numbers can never be logged on the watch | The core of this change: F1 to F18, L24 to L29 |
| 8 | Two Done taps with the phone app closed | The queue holds both, in order (F10). For a set that the phone cannot place, see find 2 above (F14) |
| 9 | The red test must say the wrong result itself | Tasks 1.2, 2.1 and 3.1 |
| 11 | Too big for one change | Split |

## Follow-ups, not in this change

- `apple-watch-foundation` makes its own list of sets ahead with empty numbers. It has to follow F9 to F18 of the shared spec.
- For a known exercise the phone app, when it is closed, names the next set with the numbers from its own list, not with a weight that he just changed on the watch. It is so today, and this change does not alter it.
