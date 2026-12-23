# Review: watch-and-phone-agree

Reviewer: goldfish-critic, 23 Dec 2026, round 1. Answers by the planning helper, 23 Dec 2026. Each find was checked in the code of origin/main first.
No find was rejected. Two are only partly right (4 and 10). One got a limit, because the fix as written would break P1 (6). Nothing was run.
Short names as in design.md. "Moved" = the change `watch-first-sets`.

| # | Size | Find | Answer | Where changed |
|---|---|---|---|---|
| 1 | Blocker | A set with no numbers on the phone can never be logged on the watch, so the "usual case" of a late set cannot happen | Right. `WorkoutCard.keep` (line 145) sends the row only when `!done.first.open`, so the watch gets "" and `LogMath.canLog` starts with `if (row.isBlank() ...) return false`. The plan was wrong to call it the usual case | Moved. The late set left this change |
| 2 | Major | The link rule breaks L13 when the old install's `seq` is higher | Right. `seq > lastSeq` stood alone, also for an item that is read again. The rule is now the one the main chat gave. "A new pairing resets the watch" was wrong: Google's page "Transfer Wear OS data to a new mobile device" says that since Wear OS 4 a watch moves to a new phone and keeps its own data | design.md section 3 (rule, table, new phone), "User states"; spec L13, L23; tasks 3.1, 4.1 |
| 3 | Major | A new workout during the question: the old set is sent and the watch says "Saved" | Right. The new workout's row has another `setKey`, so `confirmed` was true. In today's code it is worse: `sendSet` reads the new row and saves the new workout's first set | design.md section 2 (`sameWorkout`); spec D10; tasks 1.5, 1.8 |
| 4 | Major | The set is lost when the watch screen closes during the question | Partly right. The timer (`LaunchedEffect`, MainActivity 366) lives as long as the screen object. It dies when MettleUp is closed for good or Android ends it; after Home it runs on, but only while the processor is awake. Both cases are fixed as decided. `WAKE_LOCK` is in the watch manifest (line 11). Found while checking: a rebuild by the system (a language change) also lost the set, because only our own repair fills `keptLogUi` (line 611) | design.md section 2, "The screen goes away"; spec D11, D12; tasks 1.6, 1.8, 2.6, 4.2 (`K-done-home`) |
| 5 | Major | `FakePhone.rest()` needs `WatchSync.rest`, which came three groups later | Right. The rest part stands inside `WatchSync.apply` today | tasks 1.1 (b), 1.2, 3.1 |
| 6 | Major, suspected | `phoneAppDeclared` stays on when the capability is empty but items still arrive | Right by reading, not reproduced. One limit: only a NEW item or `/forge/open` clears it. `WatchSync.refresh` reads the stored items at each opening, so clearing there would keep "Get MettleUp on your phone" away for ever if a removed phone app leaves its items | design.md section 5; spec P1, P5 and the requirement text; tasks 3.6, 4.1 |
| 7 | Minor | A number typed on the phone during the question must win | Right. Today it wins for a box that was not changed on the watch, because `sendSet` reads the snapshot again. The kept set would have broken that | design.md section 2 (`heldNow`, `wMine`, `rMine`); spec D13; tasks 1.7, 1.8 |
| 8 | Minor | Two Done taps with the phone app closed: the second replaces the first | Right for `PendingDone` (`RestCard.keepPending`, one slot). It cannot happen before find 1 is fixed | Moved |
| 9 | Minor | The red test must assert the wrong result itself | Right. `expected = AssertionError` also passes when the test breaks for another reason | tasks 1.3, 1.4, 1.5 |
| 10 | Minor | A "Workout started" card for a workout that is closed already | Partly covered before: a late message for a start that the watch knew as closed was ignored. Two holes were open: the closing item did not name its start, and the card comes 4 seconds after `open` with no second look (`WorkoutStarted.open`) | design.md section 3 (`workoutStart` also on the closing item), section 4 (`cardDue`); spec S8; tasks 2.3, 3.3, 4.1 |
| 11 | Minor | Too big for one change | Split as the main chat decided. This change has 31 tasks and lands first | proposal.md, tasks.md |

## Fresh code review (task 4.8, 23 Dec 2026)

The fixes are written, and no Kotlin test or watch run has proven them yet.

| # | Find | What changed |
|---|---|---|
| 1 | The cloud check `K-done-home` counted a log line that is written before the set goes, so a set that the watch then refused was also a PASS | PASS now also needs exactly one line that `/forge/act/done` was sent or tried, and no "set not sent" line. A FAIL names what was missing (`watch_keep_screen_uat.sh`) |
| 2 | An empty answer of the watch read as "the card is gone" or "MettleUp is not in front" | "Gone" needs a whole answer (the first line of the list and the section after it). An empty one is asked again, then the result is INFO or FAIL with "no answer from the watch". Also in `K-start-off`, `K-start-on`, `K-start-same`, `K-over-card`, `B-notice` and `R-restart` (`watch_dim_uat.sh`) |
| 3 | A workout that was thrown away within about 4.5 seconds could still open MettleUp on the watch (the second round of `openWatch`) | The second round stops when that workout is not the open one any more: `WearWire.openStill`, with a test in `WearWireTest` |
| 4 | After HOME the 10-second timer could run before the screen saw the phone's new row: a false "Not saved", and "Exercise done" was skipped | The timer asks `SetSender.timeUp`, which reads the newest row first. Two tests in `SetSenderTest` |
| 5 | -15 near the end of a rest can buzz twice (watch ends at 1 s, the phone's "1 s from now" comes after) | Nothing: old, not from this change; own card in the next batch |
| 6 | No test ran `WearLink.kt` (the counter of the link) | The file work is in `WearLink.Counter`, which needs no Android; same behaviour. New `WearLinkTest` with 4 tests |
