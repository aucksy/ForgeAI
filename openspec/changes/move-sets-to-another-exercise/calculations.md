# Calculation map: every place that reads, keeps or compares a set

All paths are under `apps/mobile/src/` at commit fcfb1667f. **Proven** = the lines were read for this plan. **List** = read by one of the three separate lists (31 Dec 2026), not read again here. Nothing was run.

## The one rule

After a move, every number in the app is the same as if the member had logged those sets on the right exercise from the start, and the wrong exercise is the same as if they were never logged there.

## Why a move in the draft can meet the rule

| Fact | Where | Status |
|---|---|---|
| In a running workout nothing about its sets is stored except the draft; rows are written at Finish, ticked rows only | `tracker/store/activeWorkoutStore.ts:3519-3636`, `tracker/services/draftSets.ts:53-134` | Proven |
| An edited workout is saved by deleting all its rows and record rows and inserting the draft's rows again | `tracker/db/sessionEdit.ts:75-134` | Proven |
| Each insert, delete or changed row marks its exercise in `training_changes` and moves `#version`, so BOTH exercises are marked | `tracker/db/trackerSchema.ts:216-224` | Proven |
| Kept records are worked out again for every marked exercise; an exercise with no sets left is dropped | `tracker/services/recordsService.ts:183-205` | Proven |
| Home, History and volume keep results against SQLite's own write counters, so any write refreshes them | `tracker/db/dataStamp.ts:1-60` | Proven |

So the move changes the DRAFT only and never writes to `set_entries` itself. Finish and Save stay the only writers. No formula is copied.

## Kept results (the places where an old number could stay)

| Result | When it runs | Source loses a set | Target gets a set | The plan |
|---|---|---|---|---|
| `personal_records`, Finish: `checkAndRecordPrs` (`db/repos/prRepo.ts:76-178`), by exercise id | At Finish | No row is written: the set is not on it | Row written if it beats all earlier workouts | Same as path A, nothing to do |
| `personal_records`, every other path: `reconcilePrsForExercises` (`tracker/services/prRebuild.ts:211-249`) | On Save of an edit, a delete, an import, a restore, a cloud copy | **FAULT TODAY: only the workouts with the heaviest set and the best estimated strength are checked again.** 80, a wrong 140, 90, 100: after the 140 goes, the 90 never gets its row | **FAULT TODAY: a later workout keeps its row although an earlier one now beats it** | Task 1.2: the full rebuild `rebuildRecordLog` (`tracker/db/exerciseManage.ts:115-158`) for every exercise. Read, not run; its time with 500 workouts is not measured (task 1.3) |
| Records kept in memory (`recordsService.ts:140-232`) | On the next read | Marked, worked out again | Marked, worked out again | Nothing to do |
| Targets kept in memory (`tracker/services/coachTargets.ts:206-218`) | On a card build and the next workout | The key holds `trainingVersion`, which moves with every saved set, so an old answer is never used | Same | Nothing to do. The 24 steps of the Target formula are answered below |
| `bests` on a draft card (`activeWorkoutStore.ts:1312`, `3175-3184`) | On a card build | Unchanged: it holds only finished workouts | The target card has its own; a new card reads them | Nothing to do |
| `recordToasted` on a card (`activeWorkoutStore.ts:3186`, `liveRecords.ts:229-238`) | At a tick | Would silence a later true record on this exercise, also when one normal set stayed ticked | Not set | Cleared on the source unless a set that stays is a record itself (D14) |
| `beatMemo` (`activeWorkoutStore.ts:1824`), a WeakMap by card object | At each hint | New card object, so worked out again | Same | Nothing to do |
| Badges (`badgesService.ts:29-68`, `engine/badges.ts:130-202`) | At each read, from workouts and record events | Not stored: worked out again, so a badge from a wrong record goes | Worked out again | Nothing to do. The member may see a badge go. The owner summary says so |

Readers of the stored record log, so of the gap: the coach (`ai/tools.ts:224`), analytics (`services/analytics.ts:104, 185-194`), Home strength (`services/dashboard.ts:76`), `tracker/services/records.ts:31`. `getAllPrs` takes the highest row, so its value stays right; a list of record events does not.

## Worked out from the live draft (no kept result)

| Calculation | Where | Reads the exercise from | After a move |
|---|---|---|---|
| Previous per row, by place and kind (warm-up, drop, other) | `activeWorkoutStore.ts:1660-1713` | The card's `previousSets` | The moved row reads the target's Previous for its new place |
| Hint of a row, extra reps, goal | `activeWorkoutStore.ts:1774-2240` (List for 1830-2240) | Card, its Target, ticked rows above | Both cards work it out again |
| Medal on a row, record pop-up | `liveRecords.ts:129-250` | Exercise id, card order, `bests` | Medal follows; no pop-up is fired by a move |
| Highlighted exercise, notification and watch next set | `liveCard.ts:133-150`, `restDone.ts:217-228` | The newest `doneAt` | Follows by itself because `doneAt` moves with the set |
| Rest before each set | `engine/restTaken.ts:86-107` | Tick times in one card | Measured at Finish against the target card's rest; not for supersets |
| Running rest timer | `restTimerStore.ts` `source` (exKey, setKey) | The set that started it | Must be pointed at the target card, or an untick no longer cancels it |
| "Update routine?" | `routineOffer.ts:48-101`, `routineDiff.ts:59-107` | Row count and types against `startRows`, `startTypes` | False question unless the source gets its start rows and types back (D7, D28). After a swap the new half has only the open rows, so rows are added there (D9) |
| Counting saved with a set | `draftSets.ts:115-116` | Row `loadMode`, else the card's | In an edit the row carries the OLD exercise's counting: a per-hand 60 kg would count twice on a barbell. Must take the target's (design rule D11) |

## Why no other kept result can stay old

Three searches over the whole app code, not only over the files that name a set:

| Search | Result |
|---|---|
| Tables that hold an exercise | Only 5: `set_entries`, `personal_records`, `plan_exercises` (routines), `exercise_prefs` (rest, records start day), `training_changes` (the marks). Only the first two hold what a member lifted |
| Values kept in memory for the whole run of the app | 10 can hold a result of an exercise: records (`recordsService.ts:122`), badges (`badgesService.ts:27`), Targets (`coachTargets.ts:404`, `targetStore.ts`), kilo rules (`volumeService.ts:117`), folders (`workoutFolders.ts:14`), "Targets met" (`targetsMet.ts:66`), the routine question (`routineOffer.ts:127`), `beatMemo` and `replacedLastTimes` (`activeWorkoutStore.ts:1824`, `1543`). Each one is answered in this file |
| Settings that are stored by name | One holds exercises that were done: the last empty workout (`emptyWorkoutMemory.ts:18`). It is a named exception |

So every other screen works its numbers out again from `set_entries`, by exercise id. It follows by itself when the rows are right.

## Faults that members have today, in the path of a move

| Fault | Proof by reading | Who is hit | Repair |
|---|---|---|---|
| The record log is repaired only at its top | `prRebuild.ts:211-249`. The cloud copy deletes record rows (`cloud/copyLocal.ts:572`) and calls the same repair (`cloud/copySync.ts:565`), so a second phone has rows for at most 2 workouts of each exercise. A backup restore deletes all rows (`backup/backupRestore.ts:211`) and calls it too (`:864`); `backupCoverage.ts:253` says that records are worked out again from the sets after a restore | The strength trend (`services/analytics.ts:107, 152`) and the coach (`ai/tools.ts:224`). The record screens, medals and badges are worked out from the sets and stay right | Tasks 1.1-1.4, and 1.8 for phones that have the gap already |
| Two cards of one exercise become one after an edit | `buildEditDraft` never sets `card` (`editDraft.ts:43-106`), so `draftToRichSets` writes no card number (`draftSets.ts:73, 117`). It is refused only when notes or supersets differ (`editDraft.ts:141-156`) | A member with a heavy and a back-off card who edits that workout: Previous of the back-off card is lost | Tasks 1.5-1.7 |
| Previous in the editor ignores counting | `activeWorkoutStore.ts:3694`: `toPrevSet(s, lt)` without the counting; a live card passes it (`:1336`) | Only when the counting of an exercise was changed | Task 1.7 |
| Previous in the editor can come from an easy week | `activeWorkoutStore.ts:3662`: this read has no `skipEasy`; the live card has it (`:1307`) | A member who edits the workout after an easy week | Task 1.7 |

## Where the one rule cannot be reached

| Place | Reason | What happens |
|---|---|---|
| Rest before a set, finished workout | Tick times are not saved; only the rest in seconds and the planned rest (`trackerSets.ts:101-107`) | The seconds stay when the set above moved too, else they are cleared. The planned rest becomes the rest of the right exercise as it is set now; it can have been another one on that day |
| Order of sets, finished workout, when the right exercise had sets already | No tick times are saved | The moved sets stand last, so the pairing with Previous can differ from the true order |
| End of the running rest | The rest runs already, and the member watches it | It keeps its end, also when the right exercise has another rest length. The next rest is right |
| "Remember the previous empty workout" | Written only at Finish (`activeWorkoutStore.ts:3592-3598`) | A move after Finish does not change the list of the next empty workout |
| Note | Stored on the first set of an exercise (`draftSets.ts:75, 110`), and it can be a carried note | It stays with its exercise. When that exercise leaves the workout, the note goes to the right exercise, so it is never lost |
| Words already seen: record pop-up, line after a tick | Already seen | They cannot be taken back; the medal and the record go. The right exercise had no pop-up, so its next record can still show one |
| Chat card of a workout that the coach logged | A chat message is written once and never changed (`chatRepo.ts:76`; no UPDATE of `chat_messages` exists) | The old chat card keeps the wrong exercise |
| Type of day of a workout that the coach logged | Guessed from the muscles at that moment (`ai/tools.ts:207`), and an edit writes the old value back (`activeWorkoutStore.ts:3726, 3867`) | Two look-alikes have the same muscle, so it stays right. For two different muscles the member changes it by hand |
| Counting of the day, finished workout | The counting of the right exercise was changed after that day, and the exercise was not in that workout | The set gets the counting of now |
| Estimate record after an easy first week | Finish and the rebuild differ today: 100 x 5 in an easy week, then 95 x 12 (`prRepo.ts:152`, `exerciseManage.ts:155`) | The rebuild is right: a lighter set is no record |
| Failure mark in a finished workout | The saved workout does not keep what the routine planned (`editDraft.ts:84-97`) | The mark goes along. No kilo and no suggestion changes (`progression.ts:795`) |
| Superset number of the partner, finished workout | The wrong exercise left the superset, and one exercise alone is none (`workoutOrder.ts:73-91`) | The partner has no superset number; logged right it would keep it |
| Texts, pictures and files that were shared or sent | They left the app | They keep the old exercise |
| A challenge that ended, and a machine-use week that was already worked out | The server keeps the result (`0037_leaderboard.sql:221-240`, `0048:381`, `0049:213-232`) | They stay |
| Gym side after "Save changes" with no network | A failed send can wait up to 6 hours (`mateShare.ts:56-59, 101-104`); another saved workout or an app restart sends at once | As after any edit today |
| A second phone that is signed in already | It does not fetch an edit by itself, and the newest edit of the whole workout wins | As after any edit today |
| A routine that was imported before the move | It took the set types of that day (`routineMerge.ts:447`, runs only at an import) | It keeps them |
| A repeated Hevy import of a timed exercise | It adds timed sets that the workout does not have, one time per phone (`hevyImport.ts:1383-1398`) | Rare. The moved timed exercise can come back once |

Help on an assisted exercise is stored as a minus weight (`logTypes.ts` header, `draftSets.ts:103`). The move works on the typed number, so the sign follows the target's kind at Finish or Save.

## Compared with the separate lists

The three lists were made without this map: part 1 (store and save), part 2 (readers and the suggestion), part 3 (sends, server, watches, cloud copy). A place that stands in more than one list is one row here. "Before": **no** = my map did not have it; **name** = my map had only the file name with "To read", so no answer.

Answers: **Follows** = right by itself after a move. **Repaired** = by the task named. **Not affected** = it does not read the exercise of a set. **Exception** = named above in "Where the one rule cannot be reached".

### A. In the lists, not answered in my map

| # | Place | Before | Answer | Why |
|---|---|---|---|---|
| A01 | "Check this number" question at a tick | no | Repaired, 2.3 | It stays open on the old set (`tickFollowUp.ts:42-45`); `clearTypo` (`workoutUiStore.ts:105`) takes it away |
| A02 | Line after a tick, against the previous workout | name | Exception | It was seen already. The next tick reads the right card (`tickFollowUp.ts:69`) |
| A03 | Targets on the open screen | no | Follows | They load again when the list of cards changes (`targetStore.ts:140`, `active.tsx:560`). An old answer after a saved edit cannot happen: only one workout can be open (`useWorkoutActions.ts:98`) |
| A04 | New rest length while a rest runs | no | Repaired, 2.5 | It looks for the exercise that started the rest (`activeWorkoutStore.ts:2371-2378`) |
| A05 | Late "Done" from the watch or the notification | no | Repaired, 2.1 and 2.7 | It looks for the exercise first, then the set (`restDone.ts:303, 334`). A "Done" for an open row is always a new set, so that row must keep its key, or the app says that the set is not saved (D25) |
| A06 | Undo bar of a rest change | no | Repaired, 2.3 | `lastRest` names a card (`activeWorkoutStore.ts:3017`) |
| A07 | Numbers filled by a tick (`autoFilled`) | no | Follows | An untick clears them again, as today |
| A08 | Previous numbers kept from before a restart | no | Not affected | Used only for a tick from before the app was opened (`activeWorkoutStore.ts:1543-1552`), by card; no card loses its key |
| A09 | Numbers carried in by "Swap exercise" (`startFrom`, close group) | no | Not affected | Only a grey hint while the exercise has no Previous (`activeWorkoutStore.ts:1645`); never stored |
| A10 | "Previous: day" line | no | Follows | It belongs to the card, not to the row (`lastFrom`) |
| A11 | Rest length saved for an exercise | no | Not affected | Only the member's own choice writes it (`exercisePrefs.ts:25`) |
| A12 | "Start records fresh" day | no | Follows | `rebuildRecordLog` reads it (`exerciseManage.ts:118`) |
| A13 | Counting changed later, stamped on old sets | no | Follows, with one exception | It goes by exercise (`exerciseInfo.ts:159`). A set that is moved now into an old workout gets the counting of its neighbours there, else that of now: see the exceptions |
| A14 | Superset number of a saved set | no | Follows | Written from the card (`draftSets.ts:109`) |
| A15 | Chat card of a logged workout | no | Exception | Never changed after it is written |
| A16 | Type of day of a workout that the coach logged | no | Exception | Written back unchanged |
| A17 | Cloud copy queue | no | Follows | Any write moves the stamp (`copySync.ts:634-800`) |
| A18 | A kept row loses its measured rest at Save | no | Not affected | A kept row is never moved. Small fault today, not repaired here |
| A19 | "Targets met" mark | name | Not affected | Only the finish page reads it (`finish.tsx:164`); an edit ends on the workout page |
| A20 | "Try / Stay" answer | no | Not affected | The member's own answer (`trackerPrefsStore.ts:232`) |
| A21 | Running balance block | no | Not affected | Made from the member's choice, not from sets (List) |
| A22 | Name of the workout | no | Not affected | The routine or the time of day (List) |
| A23 | Kilo totals and their rules | name | Follows | Kept against every write (`volumeService.ts:117`) |
| A24 | Weekly kilos, muscles, consistency | name | Follows | Worked out new (List) |
| A25 | Exercise history | name | Follows | Worked out new (List) |
| A26 | Note that is carried to the next workout | name | Follows | From the newest workout that has the exercise (`exercisePrefs.ts:94-127`). A note must not get lost when its exercise leaves: D18 |
| A27 | Exercise page: records, chart, history | no | Follows | Reads again when it comes to the front |
| A28 | Strength level | name | Follows | Nothing stored but the men or women choice (List) |
| A29 | Muscles ready | name | Follows | `readinessService.ts:16` (List) |
| A30 | This week against usual, top lifts, body map | name | Follows | `progressTop.ts:42-134` (List) |
| A31 | "Main exercises" | name | Follows | It counts warm-ups too (`statisticsService.ts:28-60`), so warm-ups move by default: D24 |
| A32 | "Recent" exercises | name | Follows | The same (`recentExercises.ts:9, 29`) |
| A33 | Month and year reports, period text | name | Follows | Texts that were shared are an exception |
| A34 | History list and its search | name | Follows | `historyFeed.ts:67-83` (List) |
| A35 | Workout note and comparison | no | Follows | It compares by routine, else by type of day (A16) |
| A36 | Balance card | no | Follows | Worked out new (List) |
| A37 | Muscle tip | name | Follows | `muscleTips.ts:179` (List) |
| A38 | "Ask your own AI" text | name | Follows | A text that was sent is an exception |
| A39 | History of the quick workout | name | Follows | By library key (List) |
| A40 | Which routine is next | name | Follows | It guesses from exercises only when no routine is saved (`todayService.ts:60-66`) |
| A41 | History file | name | Follows | An old file is an exception |
| A42 | Set types of an imported routine | name | Exception | `routineMerge.ts:447` |
| A43 | Limit of 7 own exercises | no | Not affected | It counts exercises, not sets (`exerciseLimit.ts:33-44`) |
| A44 | Repeated Hevy import | no | Exception | Timed exercises only, one time |
| A45 | Trainer: kilos, best lifts, new bests | name | Follows | Sent again and replaced, 12 weeks (`trainerSync.ts:127-170`, List) |
| A46 | Trainer: recent workouts | name | Follows | Sent again and replaced, 12 months (`trainerSync.ts:177-198`, List) |
| A47 | Gym panel: charts and best lifts by name | no | Follows | Worked out from the last send (List) |
| A48 | Profile for gym mates | name | Follows | Sent again and replaced, 60 days (`mateSync.ts:34-60`, List) |
| A49 | Machine use, starts | name | Follows | Sent again and replaced, 35 days (`machineBusySync.ts:48-68`, List) |
| A50 | Machine use, week that was worked out | no | Exception | Kept on the server |
| A51 | Leaderboard and challenge kilos | name | Follows | Sent again, 31 days. They change when the two exercises count in another way: that is right, because correct logging would have given the same number. A kg challenge that still runs counts with the new kg, so its free days can come or go (D31, owner summary) |
| A52 | Leaderboard and challenge workouts | name | Not affected | A workout with one working set counts; a move keeps the sets |
| A53 | Result of an ended challenge | no | Exception | Kept on the server |
| A54 | Days of the workout offer | name | Not affected | Day, minutes, number of sets: none of them changes |
| A55 | Plus for life | name | Not affected | Workout, start and end only |
| A56 | Cloud copy of a workout | name | Follows | Replaced as a whole (List) |
| A57 | Health Connect | name | Not affected | Number of working sets, and seconds of sets with a distance (`healthConnect.ts:282-294`); D12 keeps both |
| A58 | Send that failed | no | Exception | Up to 6 hours, as after any edit today |
| A59 | Second phone that is signed in | no | Exception | As after any edit today |
| A60 | Bring-back loses the measured rest | no | Not affected | The cloud format has no place for it (`pack.ts:16-18`). A fault today for every workout, moved or not |
| A61 | Second leaderboard send within 15 seconds | no | Exception | The phone then waits 10 minutes (`0037:314-316`) |
| A62 | Machine send while another one runs | no | Exception | Skipped until the next send (List) |
| A63 | Offer day after an edit with fewer than 6 sets | no | Not affected | A move keeps the number of sets |
| A64 | Previous in the editor from an easy week | no | Repaired, 1.7 | `activeWorkoutStore.ts:3662` |
| A65 | The coach's answers | name | Follows | Read new; the record log only while logging (`ai/tools.ts:224`) |
| A66 | Home and phone widgets | name | Follows | Drawn again after a save (`phoneSync.ts:30-85`); a search found no exercise in `Widgets.kt` |
| A67 | Report file for the gym | no | Exception | A file that was sent. A search found no exercise in it; its body was not read |

### B. The 24 steps of the suggestion (part 2, section C)

My map had one row for all of them ("To read"). No step stores a result. All answers are from the list; steps 6, 8, 16 and 17 were checked against the design rules.

| Steps | Answer |
|---|---|
| 1 trigger, 2 Plus only, 3 card and routine row, 4 which workouts count | Follows: by card list, routine and workout |
| 5 the 13 newest workouts, 7 all weights ever used, 9 main weight, 11 test day, 12 usual step, 14 break of 6 weeks, 18 step back, 20 total to beat, 21 plateau | Follows: worked out new from the sets of the exercise |
| 6 second card | Right only with the right card number: D22 |
| 8 counting | Right only with the counting of the right exercise: D11 |
| 10 sets at 0 kg or less, 17 assisted | Right only with the right sign: D21 |
| 13 two dumbbells in one total | Follows, with the counting of step 8 |
| 15 reps only, up to a cap | Follows: D12 lets no added weight into a reps-only exercise |
| 16 add weight, not after a long rest | Right only with the planned rest of the right exercise: D23 |
| 19 one more rep, goals missed | Follows: looks back at the sets of the exercise |
| 22 easy week | Follows: the mark is on the workout |
| 23 goal in the rows, 24 Previous | Follows: they read the card |

### C. In my map, not in the lists

| # | Place | Answer |
|---|---|---|
| C01 | Highlighted exercise, next set in the notification (`liveCard.ts:133-150`, `restDone.ts:217-228`) | Follows |
| C02 | `beatMemo` (`activeWorkoutStore.ts:1824`) | Follows: a new card object |
| C03 | Kept folders (`workoutFolders.ts:14`) | Follows: a stamp |
| C04 | Last rest that the iPhone posted, with the next set in it (`workoutAlerts.ts:267`), and "Rest is over" on screen (`workoutPresence.ts:313-316`) | Repaired, 2.5: posted again, or taken away |
| C05 | Records rebuild that waits after a failure (`prRebuild.ts:26-70`) | Follows: it calls the repaired function |
| C06 | One-time record repairs at the start (`prRebuild.ts:251-316`) | The model for task 1.8 |
| C07 | Restore of a backup (`backupRestore.ts:211, 864`) | Repaired, 1.2 |
| C08 | End time that Finish offers after a forgotten workout: newest tick or typing (`activeWorkoutStore.ts:128-137`) | Follows: both times move with the row |
| C09 | A drop set without its set | D4 |
| C10 | Order of the sets by time | D5 |
| C11 | End of the running rest when the rest lengths differ | Exception |
| C12 | A note whose exercise leaves the workout, also when only an empty row is left | D8, D18 |

**The two counts:** 67 places in the lists that my map did not answer (36 not there at all, 31 only as a file name), and the 24 steps of the suggestion, which my map had as one open row. 12 places in my map that the lists do not have.

### D. Where a list and my map said different things

| Point | List | My map | Who is right |
|---|---|---|---|
| Record repair after a bring-back from the cloud copy | "fully rebuilds" (part 3) | The short repair | My map. `copySync.ts:565` → `rebuildRecordsSoon` → `rebuildEach` (`prRebuild.ts:75-77`) → `reconcilePrsForExercises` (`211-249`). Only an exercise with a start day gets the full one. So "two phones can show different strength history" is true, but the bring-back is the phone with more holes |
| Counting of Previous on a live card | line 1336 | line 1348 | The list. 1345 is the same for warm-ups |
| Two cards of one exercise after an edit | "strongly suspected" | Proven | My map: `editDraft.ts:43-106` never sets `card`, `draftSets.ts:73` then takes the place on screen |
| Chat card keeps the old exercise | "suspected" | Not there | The list, now proven: the app has no UPDATE of `chat_messages` |
| Targets stay old when a finished workout is corrected while another is open | "suspected" | Not there | Cannot happen: the edit asks to discard the open workout first (`useWorkoutActions.ts:98`) |
| Apple Watch | No such app in the repository | "Not checked" | The list. `docs/ios/PARITY.yaml:96-103` says "todo", and the only Swift files are billing, crash and one test helper |
