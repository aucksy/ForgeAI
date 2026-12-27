# Review: welcome-back-true

Critic: goldfish-critic, 27 Dec 2026, with the plan, the specs and the code of build/next-088. Verdict: not ready, 17 findings (2 serious, 5 high, 8 medium, 2 low). The plan was repaired the same day.

| # | Finding | Answer |
|---|---|---|
| 1 | Fault 6 misses the main way: a verified join ends in `onFound`, and its setup questions can replace the saved profile | Taken: D0 C 6, one shared rule for both ends, a red-first store test |
| 2 | "A failed step = stay" is wrong: the phone is already empty | Taken: only a throw = stay |
| 3 | The start erase could never run: the store held no account while `checking` | Taken: the account goes in together with `checking` |
| 4 | A workout in progress has no row in `workout_sessions` | Taken: `workoutInProgress()`, a failed look = forget; the other limits are written down |
| 5 | Buttons work during the erase in D0 B | Taken: the view is `checking` before anything goes |
| 6 | Fault 1 loses the gym of the QR and keeps old state of the page | Taken: `keepLinksOver`, and a new key for the page |
| 7 | 0175 says "not applied live" | Taken: task 0.2 before the build |
| 8 | Task 7.4 needs decisions | Taken: file, stand-in, folders and part names are in the task |
| 9 | The scenario of cause (a) promises too much | Taken: only when the sign-in is refused; the rest is a written limit |
| 10 | "5 + 3 + 3 seconds" is false; an empty page meanwhile | Taken: true times, and a spinner |
| 11 | The link stands in 3 places and on a second page | Taken: all places |
| 12 | "Continue without a gym" has no error line | Taken: it goes to the main page first |
| 13 | The words of faults 5 and 7 | Taken: new words; the old test is named |
| 14 | When is the second question asked? | Taken: `askAgain`, two moments, once |
| 15 | A walk before the build into a file that is not there; no proof table | Taken: the walk is gone, a table of scenario and test is in design.md |
| 16 | A note about the next sign-in on the same phone | Not in this change: the same as for each account that is deleted now |
| 17 | An iPhone from an iCloud backup is never asked | Taken: a written limit |

Not looked at by the critic: the live server, VerifyMembership, SignFirst, gymStore, the phone flows that exist now.

## Review of the code, 27 Dec 2026

A fresh reader read the code of ffa66040c. Six finds; five are repaired the same day, each with a test that was red before.

| # | Finding | Answer |
|---|---|---|
| 1 | On Android the note "No gym on MettleUp has {number}..." is a toast of two lines, so its next step is never seen | Repaired: the app draws each note of more than 80 letters itself on both phones, with time to read it. Test: laterNoteToast, drawnJoin |
| 2 | "We could not save your setup" stays after a save that worked through Android Back, and after an erase | Repaired: a save that works clears it, and an erase clears it, so nothing stays behind for the next set-up. Test: drawnJoin, r917EraseForgetsGym |
| 3 | The buttons of the kept "Welcome back" page work while the server is asked and the phone is emptied | Repaired: only a spinner in that time, 3 seconds at most for the question; Android Back waits. Test: drawnJoin |
| 4 | The one more question is used up when it got no answer | Repaired: it asks again at the next moment, until there is a clear answer. The test also found that two questions could start at once; that is closed too. Test: restoreGateSettle |
| 5 | Two taps in one frame on "Try again" save two times | Repaired: the lock is a ref. Test: drawnJoin |
| 6 | `workoutsSince` counts only workouts that started after the reset | Not now: see "Open from build" in tasks.md |

Also: faults 4 and 5 of the plan were tested only by reading source text. Each has a test on the drawn page now (drawnJoin); both passed at once, so the code was right.

## Second review of the code, 27 Dec 2026

A fresh reader read the code of fecc9267a. Six finds, all repaired the same day.

| # | Finding | Answer |
|---|---|---|
| 1 | After a verified join whose save failed, Android Back does nothing on "We could not save your setup" | Repaired: on that page Back does the same as "Try again", for each way that leads there, and a verified join keeps its landing. Test: drawnJoin, red before |
| 2 | Android Back while "Try again" works starts a second save | Repaired: the lock is in the store, not in the button; the button reads it. Test: drawnJoin, red before |
| 3 | The question about the kept page is asked again each time the gym's colours draw the app afresh | Repaired: once in each run of the app; a page of a sign-in in the same run is not asked about. Test: drawnJoin (2 cases, red before), welcomeBackKeeps |
| 4 | When the erase lets the gym go, the app is drawn afresh and the sign-in buttons work before the erase ended | Repaired: the spinner is held outside the page until the erase ended or failed. Test: drawnJoin (2 cases, red before) |
| 5 | The erase clears the account in memory, but not the saved profile | Repaired: nothing stays behind for the next set-up. Test: eraseSavedProfile, red before |
| 6 | No test on the drawn page for the two moments of the second question | Added: drawnRestore. The code was right; the test is red when either moment is taken out |

The full check of fecc9267a (run 52095558363) was red on three tests: a catch with no reason written above it (welcomeBackMark.ts), the test key `qa_account_state` in no list of the backup, and one case of drawnJoin that gave its answer before the app had asked the question. All three are repaired.
