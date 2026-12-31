# Critic review of data-holds-full-phone

A fresh critic, 24 Dec 2026, by reading; its 12 finds came through the main chat. Each of 1 to 5 was read again in the code (branch build/train-3) before the plan changed.

| # | Grade | Find | True in the code? | Answer |
|---|---|---|---|---|
| 1 | MUST | A close after a restore leaves the records undone; the list ran as one long step | yes: backupRestore.ts:514-541 and copySync.ts:385-406 commit first, and `rebuildRecordsSoon` keeps its note only after an error | YES. Note first, cleared at the end; one step for each exercise (D1, 1.3 f). Two changes to the wording of the decision: (a) `sendRecordsRebuild` keeps no new note, because the outbox holds the item until the send ends and a second note would be sent again and again (1.3 h); (b) one more note stands BEFORE the restore's own job, else a close between its commit and the first note still loses the records |
| 2 | MUST | sessionEdit.ts works the records out after its commit; the design said "inside" | yes: :124 ends the transaction, :131-135 reconcile and swallow the error | YES. The sentence is corrected. It uses `rebuildRecordsSoon(affected, (job) => job())`: the same steps and the note, and it also covers a close, not only an error (D1, 1.3 e) |
| 3 | MUST | GUESSED_TYPE_KEY is read after the exercises are made, outside the `try` | yes: hevyImport.ts:991-993, routineImport.ts:214 | YES. Read once before the loop; the guess is written in the same step as its exercise (D1, 1.4) |
| 4 | MUST | expo-sqlite's ROLLBACK can hide "disk is full" | the code allows it (SQLiteDatabase.ts:145-147, version 56.0.6); that a phone does it is suspected | YES. `inOneStep` keeps the first error; under 30 MB free also counts as full; one proof on the filled phone (D1, D4, 3.1, 5.2) |
| 5 | SHOULD | Settings reads the line only when it opens | yes: AccountCard.tsx:60 is the only read of the page, and nothing listens to the end of a copy | YES. `onCopyEnded`, `followCopyStatus` (D4, 3.1) |
| 6 | SHOULD | The family test counts wrongly and the claim "names each place" is too big | yes | YES. Blocks are cut out, records only in named functions, 2 more words in the write pattern, the claim says 13 places and what it cannot see (D3) |
| 7 | SHOULD | Test 1.4 proves nothing in UTC | yes | YES. Asia/Kolkata, set back after (1.4) |
| 8 | SHOULD | A past workout: a close before the records job | yes: activeWorkoutStore.ts:2299-2304 | YES. The note is the first thing that `rebuildRecordsSoon` writes, right after the save (D1, 1.3 e) |
| 9 | SHOULD | Leave the "almost full" line out | the owner's hold of 9 and 10 Dec | YES. Design D5 and tasks 3.2, 3.3, 5.2 of the first version are gone; "Not in this change" says so |
| 10 | SMALL | The records step after an import fails with no word | yes: hevyImport.ts:1472-1474 | YES. Logged, and the note stays (D1, D2) |
| 11 | SMALL | A spy on `runAsync` does not see BEGIN and COMMIT | yes: realDb.ts:109-118 uses `raw.exec` | YES. Spy on `raw.exec` and `raw.run` (1.3 k) |
| 12 | SMALL | Say that one step for each exercise keeps the time short | - | YES (D1) |

## Found while the papers were repaired

- The picture of the new line would have been a matter of luck: a test link brings the app to the front, a copy starts 1 second later and its scan takes the line away. The link stops the copy first now (D4, 3.2), and the iPhone steps have their tap on "Open" (5.3).

## The two parts that the critic did not read

- **The `ALLOWED` table:** all lines were read. One reason was wrong: `insertExerciseCatalog` has a caller with no transaction, the fill of an empty exercise list. A close there leaves a half list that is never filled again. It is one step now (D1, 1.3 i). `runImport` wrote 2 marks after its transaction; they move inside. The stricter rule gives 85 lines, each with its reason.
- **Health Connect's own writes:** sends and weigh-ins are right (owed first; one transaction). A removal was noted only after an error, so a close during it left the deleted workout in Health Connect. The note comes first now (D1, 2.5).

## Code review by a fresh helper (24 Dec 2026, read only; paths under apps/mobile/)

P1: none. No deadlock, no transaction inside a transaction, `inOneStep` keeps the first error, signatures fit, nothing for Android only, words clear.

| # | Find | Repair | Done |
|---|---|---|---|
| R1 (P2) | `backupRestore.ts` 515-529 and `copySync.ts` 417-418: when the queued job throws, `recordsDone()` never runs; `running['*']` stays above 0 until the app starts again, so a later success never settles the note, and each drain rebuilds every exercise in one job | `await recordsDone()` in both failure paths (the transaction rolled back) | Yes, and more: a restore or bring-back that wrote nothing drops its note. When the data is in and only a later read or mark fails, the hold ends but the note STAYS (`recordsDone(false)`): in `copySync.ts` the marks are written after the merge commits, so a plain `recordsDone()` there would lose the records. A note that waited before a hold is never taken away by it. Cases (f) in allOrNothingReal |
| R2 (P2) | `outboxSenders.ts` 30: the rebuild note is dropped after 8 tries; a return to the app counts as a try and a merged note takes over the old count, so on a phone that stays full the note is lost and records stay wrong | no `maxTries` for this kind; the 30-day limit stays | Yes. No `maxTries`; the 30 days stay. Case: 12 failed tries, then right |
| R3 (P2) | The note comes after the commit in `sessionEdit.ts` 101, `activeWorkoutStore.ts` 2274, `importSafety.ts` 207 (undo), `dataActions.ts` 533 and 574 (demo removal), `hevyImport.ts` 1478 and `phoneSync.ts` 34: a close between them leaves records wrong | inside the queued job, just before the transaction: `const done = await holdRecordsRebuild()`; `done()` after `rebuildRecordsSoon`, and also when the save throws. Not a plain `keepRecordsRebuild(ids)`: a rebuild that is just ending can settle it. `sessionEdit.test.ts` needs the name in its stand-in | Yes, at all 7 places: `withRecordsNote(save)` in prRebuild.ts, inside the queued job, before the transaction; a save that throws lets the note go. Finish (`phoneSync.ts` 34) first looks if an exercise counts from a day; without one: one read, no note, no write. Finish does not wait for the rebuild; `phoneAfterWorkout` ends the note. Demo removal: when the exercises cannot be read afterwards, the note stays |
| R4 (P3) | `outbox.ts` 215: `inFlight` clears before the locked result step; a keep that reads at that moment keeps the old id, and the finished send deletes it | clear it inside that lock | Yes, first line inside the lock. Case in d46Outbox |
| R5 (P3) | `prRebuild.ts` 326: the fallback delete holds no `begin`, so a rebuild beside it can settle its note before the delete; `keepOutbox` also hides a failed write | hold it as the others do | Yes: note and delete in one queued job, with `begin`. If the phone store did not write the note, the rebuild is tried again at once. If that fails too, nothing keeps it: `recordsCatchUp` is then true, but no later start knows of it |
| R6 (P3) | `copySync.ts` 561: after a failed forced scan with unchanged data the next copy skips the scan, so "in a moment" stays | `|| scanFailed` | Yes. Case in cloudCopy (another error than "full", nothing new on the phone) |
| R7 (P3) | `hevyImport.ts` 975-1000: when the second new exercise fails, the first stays, but the screen says "Nothing was changed" | one step around the loop | Yes: one step for all new exercises, with the note of the guesses; nothing new = no queue. The words are true now |
| R8 (P3) | `import/index.tsx` 211: Replace writes the outbox two times for each workout, and a close loses the untried ones | keep one note with all ids first | Yes: `removeWorkoutsFromHealth(ids)`, one note before the first removal. The note holds at most 500 ids (as before): with more, the oldest are not in it, but they are removed first |

Tests that miss a fault: 1.3 (e) closes at the rebuild, after the note; no case for the note that a failed restore leaves, for the 8 tries, or for a phone store that does not write; "space again" uses `force: true`, which hides R6. `plansService.ts` 228: its callers were not opened.

**After the repairs (24 Dec 2026, by reading and on the small runner; nothing ran in the cloud):**
- The missing cases are written: a close right after each save, the note after a failed restore, 12 tries, a phone store that does not write, a look that failed with no `force`.
- `plansService.ts` 228: its caller is `routineShare.ts` `pickAndImportRoutineFile`, then `app/programs/index.tsx` `importFile`, which has a `catch`. So the new throw reaches the member as the pop-up "Could not open that file: That file couldn't be opened. Ask the sender to share it again, then try again." It is not silent and no edit is written over. Two old weak points, not changed here: the advice is wrong when the phone's storage is the cause, and exercises that the file made before the stop stay without a word (`RoutineSaveError` is thrown only for a link).
