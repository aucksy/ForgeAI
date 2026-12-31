# Review of the plan and the code

A fresh helper that built nothing, 29 December 2026. First verdict: SAVE no, until find 1 is closed. The big saves and the start-up step: right as they are, no job of the 11 waits for itself.

| # | Point | Answer |
|---|---|---|
| 1 | SERIOUS, new with this change: a small mark of the person before could wait and land after "Erase all data". Proven with two real links | Closed. Small saves do not wait any more: `setMeta` is as it was. Test "the mark of the person before does not come back after the erase" |
| 2 | Two waiting saves of one mark: the older one could land last | Closed in the same way |
| 3 | No test held the database during the start-up step | Taken: "another save holds the database for a moment: the app still starts" |
| 4 | The plan promised that no small save is lost | Taken: the words are out; new scenarios for a small save during the setup and during an erase |
| 5 | `isDbLocked` did not see an error that is a plain object | Taken, with a test |
| 6 | A comment about the place of SQLite's words was not true | Taken |
| 7 | The test database has foreign keys on for the second link; the phone has not | Said in the helper: stricter than the phone |

Which small save it was: the reviewer also names `sendPendingTick` (shop/termsTickRun.ts), not proven, because the log does not name it. When it is refused, the note stays and is sent again at the next look.

Left over, as before this change: a slow job that saves its first mark after an erase is not stopped by the erase mark. Not in this change.
