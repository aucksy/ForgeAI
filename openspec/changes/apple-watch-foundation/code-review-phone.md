# Code review: the phone's rules for Apple Watch sets (R-1166, section 4)

24 Dec 2026. A fresh helper read the commits `6edd2a6af..90194a577` without having written them, then repaired its own finds.
Read only: no test has run yet, neither before nor after the repairs. Because the reviewer also made the repairs, the
repairs themselves still need another pair of eyes (task 6.2).

No way was found in normal use to lose a set or to save it two times.

| Find | Level | What was done |
|---|---|---|
| S1: a late set ends a pause the member set by hand; the break counts as training time | P2 | NOT repaired: one line in `activeWorkoutStore.ts`, a file of another chat (see "Open from build") |
| S2: during an erase or the demo, a set could write the old workout into the emptied database | P3 | Repaired: a set touches the open workout only when the database holds it too; test |
| A failed read, write or answer had no retry of its own | P3 | Repaired: one timer of 15 seconds after an error; test |
| "Save them" was guessed from the number of saved sets, so a row left out could get `already` | P3 | Repaired: the row's numbers must be in the finished workout; tests |
| The test "the save fails" could be red by chance (the ended app's own save retry) | P3 | Repaired: the ended app's write queue stands still |
| Numbers in `values` had no limits | P4 | Repaired; test |
| A time or metres typed on the phone joined a set without them | P4 | Repaired; test |
| His own rest that is already over did not count as newer | P4 | Repaired; test |
| After `leave`, the next rest was linked to the late set | P4 | Repaired; test |
| Record sound and pop-ups for a set that is very late | P4 | Repaired: none after 10 minutes; test |
| Sets were handled before the unit setting was read back | P4 | Repaired; no test of its own |
| `noWorkout` and `unreadable` rows stayed for ever | P4 | Repaired: 90 days; test |
| The rows were not noted again after a wipe | P4 | Repaired; no test of its own |
| Sets of two watches were mixed | P4 | Repaired: the native order is kept; no test of its own |

## Rules that had no test
Added: his own rest started by button after Done; the app comes to the front; a failed answer, then a later set; thrown away
between the tick and the answer.

Still with no test of their own: sets logged before the lock are saved; a Finish that fails; publishing waits for the unit
setting and the plan; a real sign-out (the test uses another workout id); a real swap of an exercise (it keeps the card's key
and makes new rows); the demo loaded with the link on; records and summary after a late set for a finished workout.
