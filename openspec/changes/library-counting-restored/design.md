# Design: library-counting-restored (R-1330)

Paths starting with `src/`, `test/`, `qa/` are under `apps/mobile/`. Base: main with commits 07761997b and 361eb1ad3. Read in the code on 25 Dec 2026; nothing was run.

## Facts the design rests on
- A set without its own counting (`set_entries.load_mode` NULL) is read with `countingOf(exercises.load_mode, library entry)`. The account copy sends sets and own exercises, never a library row, so a new phone reads NULL the library's way.
- A Hevy import sets `one` on an exercise that was never logged (`importCounting`); the Counting menu goes through `setExerciseLoadMode`.
- A bring-back is all or nothing: `pullCopy` reads every page first, one failed page ends it, and `applyExclusive` writes in ONE transaction. A half-restored phone cannot exist. A half-SENT account can.
- Totals and charts are worked out from the sets when read; records are rebuilt after the transaction. So the counting must be on the exercise before the transaction ends.
- The server looks only at kind, id length (1 to 64), `v` (1 to 100) and size (131,072 characters). `p`/`count` fits. All 402 exercises are about 24 KB (calculated).
- A signed-in app starts a forced copy 3 seconds after each start (`watchCloudCopy`). That is "the next normal copy".

## D1. The item
As text: `[1, [at, ref, loadMode, logType], ...]`, sorted by ref, only `c:` refs, empty last places dropped.
- `at`: when the change was seen (ms); 1 = before this phone kept track, time unknown. `loadMode`, `logType`: null = the library's own. A row whose member went back to the library's way stays, as `[at, ref]`.
- An old app: the leading 1 is not a row, so `unpackPrefs` returns null, `applyOne` says 'skip', no state row is written, and it never deletes or rewrites the item (same as `p:empty`, `p:rfrom`). Rest times are in `p:all`, untouched. Rows start with a number, so an old "Add to what's here" drops them.
- It grows by new places at the end of a row. A reader keeps places and values it does not know, and leaves the exercise alone for them. The leading 1 never changes; another meaning gets another id.

## D2. What the phone keeps
Meta key `COPY_COUNTING_KEY = 'cloud_copy_counting'` (JSON), "the book":
- `list`: the rows of the item, also those this phone did not use or does not know. `readLocalItems` packs the item from `list` and from nothing else. So a phone never sends a shorter list than it read.
- `here`: per key, how this phone counted and logged at the last look, as [loadMode, logType] with NULL WHERE THE PHONE EQUALS THE LIBRARY OF THIS APP VERSION. The compare uses the same form. So a correction of the library's counting in a later app version never looks like a change of the member. A corrected log type can look like one; that is accepted (D9, point 7). An empty `log_type` in the database reads as 'weight_reps', as in `src/tracker/db/exerciseInfo.ts:93`. Only a difference to `here` is a real change. A setting taken from the account is written into `here` at once (D5 and D8), so a receiving phone never counts as the one that changed it.

The key and `cloud_copy_state` are always deleted together (`clearCopyTables`, `forgetCopiedState`, `replaceAllInTransaction`). So the scan never sees "item gone" and never sends a delete for it. A phone without a list has no item and no state row: it sends nothing.

## D3. Seeing a change: `noteChanges(tx, at)`
Runs at the start of the write job in `scanCopy` and in `bringBackCopy`, before `readLocalItems`. For each library row that has sets here, or is in `here`: now = counting and log type; before = `here[key]`, else [null, null]. Different (in the null form of D2): write `[at, ref, ...]` into `list` (keep places 5 and up; `at` at least the old one plus 1) and update `here`.
No book yet (first run after the update, a sign-in, a restore): the same, with `at` = 1, and the book is saved also when it is empty, so that the next change gets a real time.
A counting on an exercise that never had sets here is not told to the account.

## D4. Sending: read, join, send
In `sendBatch`, when the batch holds `p:count`: read the account's item (`api.get('p', 'coun', 1)`; its rows count only when it is `p`/`count` with data; its TIME counts also when it is an emptied row without data), `joinRows`, and send the joined text with `editedAt` = the larger of its own and the server's. A damaged list = no list. In one write job: save `list`, and the state row with the joined hash and that `editedAt`. `markSent` gets the original rows. The read fails: ONLY `p:count` waits and is tried again; all other items of the batch are sent as today. After the read, INSIDE the write job and before `put`, look at `copySitting()` again: when it changed (erase, sign-out, another account), write nothing and stop, as `copySync.ts:275` does before the read.
- **Who wins, per exercise:** the larger `at`; equal: the account's row. A phone that lacks a row never removes it.
- When the server still names `p:count` as older (another phone sent between our read and our send), keep its queue row and set NO merge pending for it: a refusal of this item never starts the full bring-back that carries out deletes. The next copy reads, joins and sends again.
- A first copy or an import queues the item and the workouts with one time; `p` sorts before `w`, so the item goes first.

## D5. Using it on a bring-back
In `applyInTransaction`, account path only (`libraryCounting` undefined), BEFORE the `x` loop:
1. `held = keysWithSets(tx)`: the library keys that have at least one set on this phone, read before anything is written.
2. `book = joinRows(tx, rows of the item, or none)`. `planMerge` always hands the item over when it differs, also when this phone's own is newer (joining loses nothing).
3. `takeCounting`: for each row of the joined list whose exercise is here and is free: write `load_mode` and `log_type` (null = NULL and the library's type; an unknown value = leave that field), write `here`, add the exercise to `touched` (records).
   **Free** = no sets here (`held` lacks the key). Nothing else is free.

What this gives:
- **Two bring-backs in one sign-in** (`accountStore.ts` 292 and 323) use the same data: the first takes the counting and writes the workouts; the second finds the exercise with sets and changes nothing.
- **The item came later** (old phone updated later): nothing changes on the new phone; its totals stay wrong, as today. That is card R-1332, which asks the member. (Critic 2: a silent repair here could halve right totals.)
- **The item is there, but some workouts are not:** the counting is taken at once; later workouts are read right.
- **A phone in use:** its exercises have sets, so nothing changes.
- A set with its own counting is written as it is (`x.load_mode ?? ...`, copyLocal case `w`). A counting changed half-way: `setExerciseLoadMode` writes the OLD counting on every set without one before it sets the new one, in one transaction; those workouts then differ from their state row and go up with it.
- Log type rides along by the same rule: about 12 of the lines.

## D6. The backup file
A file changes the counting of an exercise only when it names it; every set of the file keeps the file's counting.
- `collectBackup` leaves `p:count` out ("libraryEdits" has it).
- The first line of the changed part is `const fromFile = libraryCounting !== undefined`. Everything that is only for the file asks `fromFile`. The account's map of D8 has another name (`accountCounting`) and is never passed as `libraryCounting`, or account sets would be stamped.
- `restoreInTransaction`: the `load_mode` part of "libraryEdits" moves BEFORE `applyInTransaction`. Replace: as today. Add: only when the exercise has no sets here and no counting of its own. The `log_type` part stays where it is.
- `resolve` in the file path (`libraryCounting` given) also calls `noteCounting` for a library row that is found, without its "same library exercise" exception. So a set of the file gets the file's counting written on it when this phone's exercise counts another way. The account path keeps the exception: nothing is written on its sets.
- Rejected: setting all library rows to NULL on Replace. A signed-in phone then reads the account's newer workouts the wrong way.

## D7. Undo while signed in, and a running workout
- **Undo:** both ways of undo, `restoreSafetyCopy` (file and Hevy undo) AND the one in `src/store/backupStore.ts` (lines 514-519, it calls `replaceAllInTransaction` itself), read the book before `replaceAllInTransaction` and write it back after it. The next `noteChanges` then sees the undo as a change made now, so it wins over a row that the 8-second copy had sent. No copy ran in between: nothing differs, nothing is sent.
- **Workout running:** `copyOnce` passes `idle: true` to `bringBackCopy`, which looks at `useActiveWorkout` again inside the write job and writes nothing when a workout runs. "Merge pending" stays; the copy after the workout does it. "Bring back my workouts" passes it too and then shows the present words `ACCOUNT_WORDS.finishWorkoutFirst`. Sign-in keeps its present way.

## D8. Together with Part 4 (F597, D12)
- The counting is taken before the `x` loop, so `noteCounting` for an own exercise that lands on a library one compares with the final counting.
- A library exercise of the copy that lands on the member's own exercise of that name: `resolve` asks `libraryCounting` for a file and `accountCounting`, a map made from the joined list, for the account. D12's sentence "the account copy does not know it" ends; its rule and tests stay.
- A library row that `resolve` has to make itself: `UPDATE exercises SET load_mode = ? WHERE id = ? AND catalog_key = ? AND load_mode IS NULL` with the value of that map, and the same value goes into `here`.

## D9. Decisions after the tests were written (MAIN, 25 Dec 2026 09:24)
These win over D2 to D8 where they differ.
1. `recordRestoreAnswer` in `src/cloud/restoreAsk.ts` (line 216, Start fresh) also deletes `COPY_COUNTING_KEY`: it is the fourth place that deletes `cloud_copy_state`.
2. A library row that `resolve` has to make itself: the `UPDATE` of D8 runs for the file AND the account (`libraryCounting ?? accountCounting`), before `noteCounting`. When the list has a row for that exercise, `log_type` is set in the same way (6).
3. `joinBeforeSend` when `readBook` is null: join the queue row's own rows with the account's rows, send them, and save NO book and NO state row.
4. `noteChanges` with a damaged or missing book also deletes the state row of `p:count`. So a missing book can never become a delete in the account.
5. The server calls the list older: the row stays in the queue and the drain loop ends for it in this copy (`markFailed`, reason `older`, or a skip for this run). It must never make the card "your workouts are not being backed up" appear (R-942): one test for that. Other older items of the same batch count for "merge pending" as today.
6. See 2.
7. A library that corrects the LOG TYPE of an exercise can look like a change of the member. Accepted: a new phone then logs as the old one. Correct the sentence in D2.
8. `noteChanges` first puts the stored `here` value into the null form of the library as it is now, then compares.
9. (Builder, 25 Dec 2026) A library row that a restore makes, with no row in the list and not named in the file, gets the library's own log type: an empty one reads as "weight and reps" and looked like a change of the member.
10. (Fresh review, 25 Dec 2026) A setting on an exercise without sets is not told to the account (D3). When a bring-back gives that exercise its first sets and the list has no row for it, the setting goes into `here` as it is (`noteBroughtBack`): this phone stays as today and tells nothing. A change made after that is told. An exercise that still has no sets is left out of `here`, so its setting is told with its first set, as in D3.
11. (Fresh review) "Replace", from a backup file or from a Drive copy, keeps the book (`keepBook`), as an undo does (D7): what the restore changed is a change made now, so this phone and the account's list agree again. Three limits: an exercise without sets in the restored data tells nothing (it leaves `here` when the restore changed it), so the account's workouts of it come back the account's way; a phone without a book stays at time 1; a Drive copy of an app that saved no countings deletes the book, as before. A file that names no setting for an exercise changes nothing on this phone, so nothing is told. `noteChanges` gives no new time to a setting that the list already has: a restore that is undone at once tells nothing.
12. (Fresh review) A phone whose date runs ahead. The server keeps the item's own time at most one day ahead, not the times inside the list. So, wherever the account's item is read (`joinWithAccount`, for D4 and D5): its rows count with the item's time at most, and a row of this phone that is later than the item gives way to the account's row, unless its change is still unsent. For that the book has a third part, `unsent`: the refs changed here since the list last reached the account (`noteChanges` adds, `markListSent` removes after a send that worked). Capping only the account's rows is not enough: the first phone still holds its far time and would send it again. All phones end with the same list, and then none sends.

## The 6 points
1. User states: specs, one scenario each. 2. Other side: tables in the proposal. 3. Feedback: no new control. 4. Fresh data on retry: a bring-back reads the whole account; a retry of the item reads it again. 5. Kill, offline: the queue is in the database; a cut read writes nothing. 6. Platforms: one shared code for Android and iPhone; watches none.

## Impact map
Rows F-phone-1521, 1522, 1523, 1524, 1533, 1511, 1512, 1021. Task 1.1 runs the impact scan; a hit that is not here stops the build.
The scan (25 Dec 2026) also names 1510 (save the file), 1525 and 1624 (Drive restore and its undo), 1613 (import undo) and 1623 (sign-in, Settings). They reach the change only through the parts of this table.

| Touched part | Also used by | Still-works proof |
|---|---|---|
| `readLocalItems`, `scanCopy` | every copy, "Start over", backup file | `cloudCopy`, `backupRoundTrip`, `restoreChoice` |
| `sendBatch` | every copy | `cloudCopy`, `copyHaltWait`, `r942BackupNeverSilent` |
| `planMerge` (one condition, only `p:count`) | sign-in, second phone, Start fresh | `copyPlan`, `cloudCopy` |
| `applyInTransaction` | account, backup file, Part 4 | `cloudCopy` (all R-1260 tests), `backupRoundTrip`, `emptyWorkoutOldApps` |
| `bringBackCopy` | sign-in, Settings, background copy | `slowRestoreStop`, `restoreRepairs` |
| `restoreSafetyCopy`, `replaceAllInTransaction`, `backupStore` undo | undo, Drive restore, Hevy undo | `undoRestore`, `backupSafety`, `hevyImportRun` |

## Critic finding -> what happens to it now
| # | Finding | Now |
|---|---|---|
| 1 | the update brings back deleted workouts | gone: no workout is sent by the update. After a Start fresh elsewhere at most this list of settings returns, as rest times do today; the restore question counts workouts only |
| 2 | the update can empty the old phone | gone: only `p:count` is sent by the update, never with a time older than the server's, so no refusal and no full bring-back |
| 3 | a new counting creates real edits that win | gone: no set is stamped on an account bring-back, so no workout changes its text |
| 4 | a phone sends its guess | gone: only a difference to `here` is told; a taken setting is written into `here`; sets are packed as today |
| 5 | workouts twice | gone: the text of a workout does not change, so the duplicate check compares as today |
| 6 | tests miss the key line | tests 2.1 to 2.4 are marked red or guard; 2.3 reads what `apiCopyPut` really sends |
| 7 | undo signed in | D7, and a signed-in undo test |
| 8 | counting changes in a running workout | D7: looked at again inside the write job |
| Critic 2 (25 Dec 08:59) | 10 finds, "build with these changes" | all in: no `open`, null form of `here`, D4 read gaps, both undo ways, `deadAccount` test, `fromFile`, tests relabelled |
| Cut | small version first | done; the backup file part stays; repair of wrong phones = R-1332 |
| Summary | too narrow, "nothing new", "by hand" | rewritten: reinstall and "Start over", one more waiting change in Settings, one workout at a time |
