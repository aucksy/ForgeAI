# Review: erase-clears-the-watch

Nothing was built or run in either round. This change was a part of `watch-small-faults-2` in the first round. **First round:** the planner himself, 25 Dec 2026, by reading the code again against the plan: 14 questions, of which these 5 belong here.

| # | Who asks | Question | Answer in the plan | Where |
|---|---|---|---|---|
| 1 | Tired owner | I erase, and start again an hour later while my watch is in the car. Does the late "forget" throw my new workout off the watch? | No (changed two times). The first draft wiped on arrival. The second compared the numbers of the two items, and find 1 showed that this is not enough. Now the "forget" names the last number before the erase | design 2.2, 2.5, 3; E4; T2 |
| 2 | Tired owner | Does the watch ask me for heart rate and alerts again after an erase? | No. The store of the questions, the tip and the news is not touched, and permissions belong to Android | design 2.7; E8; T1 |
| 3 | Old watch app | My watch app is from November. Is my data still there after "Everything erased."? | Yes, until its next update; then it reads the stored item and forgets. The erase words speak of the phone ("This phone is cleared."), so they are not false. We say it as a limit | design 3; E6 |
| 4 | Watch away | The closing item of the erased workout is sent after the "forget", so its number is higher. Does the watch then keep the old copy? | No (changed). Only a workout that is OPEN protects the copy, or a rest that runs; a closed one does not | design 2.6; T1 |
| 5 | Watch away | After the wipe the watch app opens and reads the phone's stored items again. Does the old workout come back? | No. The numbers of the last items stay (`KEPT_AT_CLEAR`), and the phone writes the closed workout again without its start time and the gym's colour (changed: before, both stayed in the Data Layer) | design 2.2, 2.6 |

**Also found then.** The stub `AmbientDiag.clean` looks like the right place for the wipe of the diary, but a test of R-695 expects that it does nothing yet; the plan uses a new function and names this. The workout's name is already gone from the watch once a workout is closed, so the audit find is a little smaller than it says; the plan names what is really left.

**Not answered here, for the main list.** A watch set that is on its way at the moment of the erase meets a phone with no workout; with the app in front it asks to open the workout screen (`case 'stale'`, JS/restDoneRun.ts:336). What the welcome screen does then was not read. The phone's own small stores of the workout card after an erase were not read either.

## Second round, 25 Dec 2026
A goldfish-critic that did not write the plan found 10 things (critic-25dec.md, one folder up). Each one was read again in the code. All 10 are right; none is refused. Two of those that belong here are taken in another way than he proposed (2 and 6).

| Find | Priority | In the code | Answer |
|---|---|---|---|
| 1 A late "forget" wipes the new workout | P1 | Right: the number is given at sending (REST/WearSync.kt:826-833), and a replaced path keeps its place in the list (REST/WearWire.kt:646-656) | His change is in: `upTo`, taken at the erase. design 2.2, 2.5; E4; T2 with a "forget" that is made first and numbered last, T8 |
| 2 The old workout goes to the watch again after the "forget" | P2 | Right: `eraseAllData` runs before `resetInMemoryState` (onboardingStore.ts:353-354), and the skipped rest posts the open card (workoutPresence.ts:144-148, 201-204) | Repaired in another place: the step does not end the rest and the workout itself (they would end two times, and an erase step would need two stores and the database); the store calls the "forget" after it has ended them. The step keeps its name, its second try and its place in the note for the next start. design 2.1; E2; T6 |
| 3 The new workout's rest is wiped | P2 | Right: the old plan kept `restSeq` and dropped the rest | His change is in, with the same rule as for the workout. design 2.6 (`newerRest`); E4; T2 runs all 6 orders |
| 4 The pounds repair misses a cold start | P2 | Right | Belongs to `watch-small-faults-2`, repaired there |
| 5 A "forget" older than 6 hours is thrown away | P3 | Right: `restore` returns for all paths (REST/WearWire.kt:707-712; 6 hours: REST/WearSync.kt:115) | His change is in, and also for a clock that went back. It is safe because of `upTo`. design 2.3; E7; T8 |
| 6 The known limit "another install" can be closed | P3 | Right | Closed with his rule (the start against the time of the erase). One part is different: a stored state with no `link` (an older watch app wrote it) is compared by number, because its counter follows the same clock; else an update of the watch app in the middle of a workout would lose that workout. design 2.5; E5, E6; T3 |
| 7 Task 1.1 can stop the build | P3 | Right | The main chat runs the scan before the build. The builder adds each missing file to the impact map with a test, and never waits. Task 1.1 |
| 8 The note says 10 minutes, the set is saved for 3 hours | P4 | Right | Belongs to `watch-small-faults-2`, repaired there |
| 9 A member without Plus gets the questions after an erase | P4 | Right: `lastLocked` was wiped, and WEAR/WatchAsks.kt:89, 99 and MainActivity.kt:392 read it | His change is in: `lastLocked` stays. design 2.6; E8; T5 |
| 10 "These tests, and no other, are red" cannot be true | P4 | Right: a test with a new name also breaks the typecheck | The first commit uses only names that exist, so the typecheck stays green; design "Red first" lists each red and green check |

**Found while repairing.**
- The list of the link's keys (watch-link-contract.json and its test) refuses a path, a key and a writer that it does not know. The old plan did not name it, and ci.yml would have been red. It is point 8 and task 3.2 now.
- An open workout from before the erase could still be on its way when the "forget" is read, because two paths have no order. The watch now raises its last numbers to `upTo`, so it is not read any more (design 2.6; E2; T4).
- `WatchLinkTest` has a helper that hands over a real item through `WatchSync.apply`. The tests use it, so they are red on the old code and also prove that the new path is let in.

## Third round, 25 Dec 2026, 02:38
A second goldfish-critic read only the repaired rule and tried to break it. **Serious finds: none in normal use.** No order of arrival made the "forget" wipe an open workout, a rest or a kept set of the same install. Seven smaller finds; the main chat read each one in the code. All are taken.

| Find | Priority | Answer |
|---|---|---|
| 1 `upTo` can be read against another install's counter: a backup brings the waiting "forget" to a new install, and it is sent with the new `link` | P3 | The "forget" names the install too: `upToLink` (design 2.2, 2.5, 2.8). Taken further than he asked: a state of another install is never wiped, so the comparison by time (`startedAt` against `at`) is out, and with it the limit "a clock that was set back" |
| 2 The erased workout can come to a watch that has no stored link for this phone | P3 | His change is in: the watch keeps `clearUpTo` and `clearUpToLink` and reads no OPEN state up to that number. One part is different: an item that ends a rest or a workout is always read; else an old rest would run on in a new workout (design 2.6; T3, T4) |
| 3 A `discard` that fails sends the old workout after its "forget" | P3 | His change is in: closed once more; still open = no "forget", and the step counts as failed (design 2.1; T6) |
| 4 The phone keeps its own copy of the watch diary | P3 | His change is in: `clearWatch` deletes it (design 2.2; E3) |
| 5 The guard in `WorkoutStarted.forget` has no test that goes red without it | P3 | The case and the right start time are in T2 |
| 6 The step can fail without a sign | P4 | `clearWatch` in restCard.ts throws when the native part does not say `true` (design 2.2; T7) |
| 7 The app ends between the save and the clean-up | P4 | The marks are saved last, in both ways (design 2.6, `obeyed`) |

**Asked by the main manager, 02:33:** a test that nothing is wiped when phone and watch belong to different accounts. The watch knows no account, it knows the install of the phone app; that is E5 and `aForgetNeverTouchesAnotherPhone` (T3).
