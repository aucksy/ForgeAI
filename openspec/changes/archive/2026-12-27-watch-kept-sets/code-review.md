# Code review of watch-kept-sets (R-1175), fresh reviewer, 24 Dec 2026, 09:36
The reviewer did not build it and read only; no test was run. **Serious finds: none.** No new way was found to lose a set, save one twice or crash the app.

| # | P | Find | Answer |
|---|---|---|---|
| 1 | P3, older than this change | They tap Finish, and while the workout is saved a watch Done arrives. The app ticks the set, but Finish made its list before that tick: the set is not in history. The old code lost it too. | Not repaired here: the place is `activeWorkoutStore.ts` (Mobile Apps). Known limit, a row of its own (F517), told to the main manager. |
| 2 | P4 | `applyQueued`: a "Done again" from the phone card that `handle` does not tick stays in the list, in neither `handed` nor `failed`. A tick and untick by hand, before the app looks again, then ticks it once more with the old numbers. | Repaired in 30b242b15: the row goes into `failed`, so a hand tick and untick reach the phone's list. New test for S7 in restDone.test.ts. |
| 3 | P4, test gap | Without the `stillCalm` line in MainActivity all unit tests stay green; only the cloud check K-ask-settings would see it. | Repaired in 30b242b15: `askFaults` in watchContract.test.ts wants the line between the wait and `settle`. |
| 4 | P4, test gap | No unit test covers the wake loop or the age taken from `heartNow`. | Repaired in 30b242b15: `heartFaults` wants both lines. |

**The four questions of task 5.2**
- Can a set be lost, saved twice or come back after an untick? Only find 1 (older) and find 2 (repaired).
- Can one bad set stop the start of the app or another set? No: a set that throws stops neither.
- Can a set go into another workout? No: an older or thrown-away workout and another member's workout save nothing.
- Can the heart number stay on the screen after the readings stop? No: the newest reading sets the age, and the loop wakes when the hold ends.

**Checked and good:** one lock for the whole list and no second lock inside it; the newer Done of a row stays when the older one goes; app and native part ship in one app; on iPhone the native part is empty; `activeWorkoutStore.ts`, the engine, the schema and `src/db` are untouched.
**Not checked by the reviewer:** a real end of the app between read and save (phone part uf510), real Bluetooth, the battery.
