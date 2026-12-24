# Design

Code read at main fa454e372. All app paths are under apps/mobile/. The same code runs on Android and iPhone. The builder makes no decision.

## D1. Plus stays when the sign-in is not known (F462)
`src/plan/plusServer.ts`:
- `mayAsk(): Promise<boolean | undefined>`. First `await initDb()` (`await import('@/db')` inside the time limit, never at the top of the file; it joins the open that runs already), then as now. The whole read runs inside `withTimeout(..., SERVER_LIMIT_MS, undefined)`. A throw or a time-out = `undefined` (with the warning as now). `isCloudConfigured()` false = false.
- `currentUserId()`: `const may = await mayAsk(); if (may === undefined) return undefined; if (!may) return null;` then as now.
- `askPlusCheck`, `askPlanDay`: `if ((await mayAsk()) !== true) return null;`.

`src/plan/playBilling.ts` `runCheck()`: new PURE `keepsUnknown(had, userId): boolean` = `had != null && had.by != null && userId === undefined`. Two places:
- at `if (server === 'none')`: when `keepsUnknown(...)` -> `return 'unknown'` before `noteBought(null)`;
- before the last `noteBought(null)` (store found nothing): the same.
All else stays: `userId === null` (really signed out) clears; a record of another account clears.

`src/plan/planSync.ts` `followOwned`: `const r = await pb.checkOwned(now); if (r === 'unknown') ownedAt = Date.now() - OWNED_EVERY_MS + OWNED_RETRY_MS;` with `const OWNED_RETRY_MS = 60_000;`. So the next return to the app after 1 minute asks again; not each return. After 'unknown' also ONE timer of 61 s that calls `followOwned(false)`, at most 5 in a row (`ownedRetries`, set to 0 by any other answer), so an app that stays open asks too; a new timer clears the old one.
'unknown' never writes `checkedOn`, so Plus is never open for ever: a record ends at its paid-up end (plus 3 days for Google), and with no end 35 days (subscription) or 180 days (lifetime) after the last good check (`boughtOpen`, no change).
New exported `followOwnedAfterAccountChange()` in planSync.ts = `ownedAt = 0; ownedRetries = 0; await followOwned(false)`, never throws. Callers: `adoptSignIn` beside `followPlanDayAfterSignIn()`, and `accountStore.signOut` after `signOutAccount()` succeeded. So the record of the account goes at once at a sign-out or an account switch, not an hour later. With payments off nothing changes (the first line returns).

## D2. A long workout is saved, or the app says so (R-947)
`src/cloud/pack.ts`: `MAX_PACKED_CHARS = 131072` (0141). This may go before 0141 is live: the old server answers TOO_BIG, `sendBatch` then sends one by one, the long one waits 6 hours between tries and Settings already says "1 change could not be saved to your account..." (true). When 0141 goes live the item goes up by itself. Change the note above the constant.

Above 131,072: `scanCopy` saves the count: new key `COPY_TOO_LONG_KEY = 'cloud_copy_too_long'` in accountMeta.ts beside LAST_COPY_KEY, value = JSON `{ n, w }` (n = all of `plan.tooBig`, w = the workouts in it), written when it differs from the kept value (after the queued job; `setMeta` as the other keys), '' when none. Each scan writes it anew, so another account never sees an old count. `planScan` puts an item in `tooBig` only when it is new or changed; change it: test the size BEFORE the "same hash" skip, so a too-long item is counted at each scan. A too-long item that was copied before (it was shorter): its state row stays, nothing is deleted. The key gets its line in `src/backup/backupCoverage.ts` ("gym sign-in: cloud copy bookkeeping", also for `cloud_copy_detail`), and both keys are cleared where LAST_COPY_KEY is cleared.
The erase warns too: `src/components/settings/DataCard.tsx` `sendFirst`: `const s = await copyStatus(); const unsent = s.waiting > 0 || s.tooLong != null;`.
`CopyStatus` gets `tooLong: { n: number; w: number } | null` (a value that cannot be parsed = null). `copyStatusLine`: `tooLong` optional; after the "waiting" case and before "all saved": when it is there:
`ACCOUNT_WORDS.tooLong(t)`: "1 workout is too long to save to your account. It stays on this phone only. To keep a copy, use \"Save my history\" in Settings, \"Save as a spreadsheet\"." / "{n} workouts are too long to save to your account. They stay on this phone only. To keep a copy, use \"Save my history\" in Settings, \"Save as a spreadsheet\"." then " Last saved: {when}." as the other lines do. When w is not n (a folder of routines is too long), the word is "item" / "items" and the last sentence is left out.

## D3. An old phone never sends back a poorer copy (C-46)
Workouts (kind 'w') ONLY. All other kinds stay as now: a bring-back merges them (rest times and record start days in one list, the profile's unit and language, a folder with new ids), so the phone's own rows differ from the server's and must go up.
`src/cloud/copyLocal.ts` `applyInTransaction`: after the apply loop and before `remember`, when `plan.apply` is not empty: read `readLocalItems(tx)` once, and for each applied item of kind 'w' (its own id, not skipped, not mapped) whose packed hash here differs from the server's hash: `localHash.set(key, <hash here>)`. The state row then holds what THIS phone could store, so the next scan sees no change and sends nothing. The edit time stays the server's.
`planMerge` stays: at a later bring-back the hashes differ, the edit time is equal, so the server's version is applied again; after an app update the phone then stores all details. When the member edits that workout on the old phone, it is sent as now (the old phone cannot keep what it does not know; accepted).
After an app update the phone must bring the full workout back BEFORE an edit: new `SET_DETAIL_VERSION = 1` in pack.ts (raised by each change that adds a set detail) and key `COPY_DETAIL_KEY = 'cloud_copy_detail'` in accountMeta.ts. At the start of `copyNow`, signed in and the kept value is not `String(SET_DETAIL_VERSION)`: one bring-back for the details; the key is written after it ended well. So each signed-in phone brings its copy back one time after this update, not at each update.
Rules of that one bring-back (repaired 24 Dec 2026 after review; `MERGE_PENDING_KEY` is NOT set for it):
1. The phone is scanned first, and nothing is sent yet. When the read fails, what changed here already waits in the queue, so Settings and "Start over" say so. No scan first when `MERGE_PENDING_KEY` is '1': the copy records may be forgotten then, and old data would be sent as new. That case stays the full bring-back.
2. Details only: the server's empty rows (deletes of other phones, a "Start fresh" there) are left out.
3. A full bring-back that is asked for during the read (a restored backup) is kept: nothing is sent, and the next copy does it.
4. Signed out during the read: `NEEDS_SIGN_IN_KEY` is set; it is cleared when a bring-back works.
At EVERY bring-back (`planBringBack` in copyPlan.ts): what the member deleted on this phone stays deleted, when the delete waits in the queue or no scan has seen it yet, unless the server holds a later edit than the delete covers. An own exercise that an incoming workout still uses comes with it. A workout too long for the account counts as edited after its last copy, so its earlier short copy (or a delete of it) never replaces it.
"Start over" (`sendFirst`) says "not saved yet" also when the copy did not end within 15 seconds, when `MERGE_PENDING_KEY` is '1', and when the phone holds a change that no scan has queued (`hasUnqueuedChanges`).
This protects from this version on. A phone with an older app keeps the fault until it updates.
`readLocalItems` takes a `Tx`, so it works inside the transaction. Cost: one read of all items per bring-back.

## D4. All or nothing (C-67)
- `src/db/queuedWrites.ts` `deleteSession`: `enqueueWrite(() => getDb().withTransactionAsync(() => deleteSessionRow(...args)))`. The frozen repo is not touched. Its 2 callers (workoutDelete.ts, prRebuild.ts) are outside any queue job.
- `src/tracker/services/workoutDelete.ts`: when `reconcile` fails, the exercises go to the outbox: new optional dep `later(ids)` = `keepOutbox(RECORDS_REBUILD_KIND, 'all', { ids }, { merge })` through a new exported `keepRecordsRebuild(ids)` in prRebuild.ts (move the 1 line from `rebuildRecordsSoon`). The outcome stays `{ deleted: true, recordsCatchUp: true }`.
- `src/tracker/services/prRebuild.ts`: `fixSingleE1rmRecords`: the UPDATE, the reconcile and `setMeta` in one `withTransactionAsync`. `fixLongSetE1rmRecords`: each lift in its own transaction, as `fixLighterSetE1rmRecords` does. `reconcilePrsForExercises`: its call of `rebuildRecordLog` stays plain, because callers hold a transaction (the restore, the fix above) or not; so wrap at the callers that are queue jobs of their own: the save of a past workout (`activeWorkoutStore.ts`, `reconciled`; on failure it also calls `keepRecordsRebuild(ids)`), `sendRecordsRebuild`, `reconcileRecordStartsForSession`, `reconcileAllRecordStarts`, `deleteSessionAndReconcile`, `rebuildRecordsSoon`'s own `enqueueWrite` default, and `workoutDelete.reconcile`, all through one helper. The helper has NO `enqueueWrite` inside, because a queue job that queues waits for itself for ever and then every save of the app waits: `reconcileInOneStep(ids)` = `getDb().withTransactionAsync(() => reconcilePrsForExercises(ids))`; each caller queues it: `enqueueWrite(() => reconcileInOneStep(ids))`. `copySync` passes its own `run` (`ownWrite`, which queues already): it gets the helper as the job. `deleteSessionAndReconcile`: a failed rebuild after the delete is caught, logged and kept with `keepRecordsRebuild`; it does not throw. Check with `git grep "reconcilePrsForExercises("` that no caller of the helper is already inside a transaction; `checkAndRecordPrs` (prRepo) opens none.

## D5. A failed read changes nothing (D-87)
- `importClockRepair.ts`: remove `.catch(() => null)` at the 3 reads. A throw leaves the mark clear; the header text already promises this. `previewImport` keeps its `.catch(() => 0)`; `runImport` then fails before it writes, and the import screen shows its present error.
- `linkFolderRepair.ts`: the same at its 3 reads (:54, :57, :114).
- `importKeys.ts` `originalStarts`: no catch on `getMeta`; `hevyImport.ts` `knownWorkouts`: no `.catch(() => [])` around `originalStarts()`. The preview or the import then shows its present error, and nothing is imported twice.
- `hevyImport.ts`: no catch at the title read in `knownWorkouts` (the column is in every opened database), at `TIMED_BACKFILL_KEY` and at `GUESSED_TYPE_KEY`: the import fails before it writes.
- `prRebuild.ts` `exercisesWithRecordStart` and `reconcileAllRecordStarts`: the catch answers `[]` only for /no such column/i; else it throws. Inside a transaction the old records then stay.
- `workoutDelete.ts`: a failed read of the exercises = `return { deleted: false }` before anything is deleted.
- `routineMerge.ts` `ROUTINE_MARKS_KEY`: no catch; the merge stops before it writes, so the member's own edits are not written over. Callers already show or log a failed merge; the test proves it for the import screen and for the gym's folder update.
- `photoBackup.ts` `isPhotoBackupOn`: stays, with `// unread-ok: this run is skipped, nothing is deleted, the next run asks again`.
- Traces: in `onboardingStore.openAndUpgrade` the 4 silent places (history index, single fix, long-set fix, the 2 `try` blocks of the clock and folder repair) and `backupStore.afterReplace` (clock repair) get `console.warn('[ForgeErr] start-up repair: <name> failed (tries again next start)', e)`. They still never block start-up.

## D6. Own workouts only (D-68)
- `historyExport.ts`: `exportedSessionIds` leaves out `demoSessionIds()` (import from '@/onboarding/db/dataActions', as coachNote.ts does; load it with `await import` when a static import makes a cycle). `readHistoryRows` is used by tests only: no change. `countWorkouts` for the card: `countOwnWorkouts()`.
- `gymReportMake.ts` uses the same writer, so the gym's report follows.
- `aiSummaryService.ts` `getAiSummaryWorkouts`: rows of `demoSessionIds()` are dropped.
- Only sample workouts: "Nothing to save yet, log a workout first." and the "Ask your own AI" empty state, both as now.
- `demoRemoval.ts`: after the removal `void refreshWidgets()` (its failure is logged).

## D7. A running workout is never lost by a failed read (found by the critic, 23 Dec 2026)
Today `hydrate` in `src/tracker/store/activeWorkoutStore.ts` reads the draft with `.catch(() => null)`: a failed read = "no saved workout", and the first save of the next workout writes over it.
- `hydrate` reads 3 times: at once, after 300 ms, after 1,000 ms. All failed: `console.warn('[ForgeErr] the running workout could not be read', e)`, module flag `draftUnread = true`, and the restore ends as now (`hydrated: true`), so nothing waits for ever.
- New `keepUnreadDraft()`, the first line of each queue job that writes or clears `DRAFT_KEY` (6 places: the draft save, its clear, the past workout, the edit left open, Finish, Discard): when `draftUnread`: read `DRAFT_KEY` again; it throws = the job fails and tries again as a failed draft save does now (nothing is written over); it reads = when the text is not empty, `setMeta(KEPT_DRAFT_KEY, raw)` (`'activeWorkoutDraftKept'`); then `draftUnread = false`.
- `hydrate`: when `DRAFT_KEY` is empty and `KEPT_DRAFT_KEY` is not: that text is the draft: write it to `DRAFT_KEY` and clear the kept key in one job, then open it as now. So the older workout opens at the next start after the new one is finished.
- `backupCoverage.ts` gets the line for `activeWorkoutDraftKept`, as for `activeWorkoutDraft`.
The Watch Apps chat may have this file open too: say it to the main manager before the build; the first on main wins, the other merges.

### D7b. One opener, and the member sees that the workout is kept (fresh review and main manager, 23 Dec 2026)
- One opener. `hydrate` runs from two places at each start (`WorkoutPresenceHost.tsx`, the Workout tab). While one restore runs, each other caller gets the SAME promise (module variable `restoring`, cleared in `finally`). So two callers never answer "no workout" for each other. `hydrated` and `active` guards stay.
- New store field `savedWorkout: 'none' | 'unread' | 'kept'`, not saved, `'none'` at the start. `'unread'` = all 3 reads failed. `'kept'` = a workout lies in `KEPT_DRAFT_KEY`: set by `keepUnreadDraft` after its move, and by the restore when `DRAFT_KEY` opened a workout and the kept key is full (so the restore reads the kept key each time; a failed read of it only leaves the field as it is). Back to `'none'` when that workout opens, or when both keys are read and empty. An erase and the demo load set it to `'none'` where they clear the keys.
- New store action `reopenSaved(): Promise<'open' | 'busy' | 'failed' | 'none'>`: `'busy'` when a workout is active; else the same restore (same shared promise, same 3 reads, same Targets wait), which here looks at `active` only and never sets `hydrated` back to false.
- New card `src/tracker/components/SavedWorkoutCard.tsx`, on the Workout tab right above `UpNextCard`. It is no notice: `pickNotice` does not know it, nothing hides it, and it has no close button. It uses `Card`, `InlineError` and `PrimaryButton`/`GhostButton` as the other cards do. A pure function `savedWorkoutCard(state, active, editing, failedAgain)` gives title, line and button, or null (nothing saved, or a saved workout is open for editing).
  - Title in each state: "Your earlier workout is saved"
  - `unread`, no workout open: "MettleUp could not open the workout you were doing. It is still on this phone." Button "Try again". After a tap that fails too: "MettleUp still could not open it. Your workout is still on this phone. Close MettleUp fully, then open it again." The button stays.
  - `unread` or `kept`, a workout is open: "It is still on this phone. Finish the workout you are doing now. Then you can open the earlier one here." No button.
  - `kept`, no workout open: "It is still on this phone. You can open it now." Button "Open earlier workout".
  - The button is busy while it works (no double tap). When the workout opens, the app does what "Resume" on the Up next card does. testIDs: `saved-workout-card`, `saved-workout-open`.
- QA builds only: `mettleup://qa-draft?reads=fail` makes the next `n` reads of the draft fail (default 3), so a phone test can show the card; a store build ignores it. Follow the way of the other `qa-` links.
- `appleSignIn.ts` (sign-in taken back by Apple) and `under18Run.ts` call `followOwnedAfterAccountChange()` after their `signOutAccount()`, as Settings does. Not inside `signOutAccount`: the erase calls that too, and a check must not run into an erase.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| plusServer.ts, playBilling.ts | MettleUp Plus page, Restore purchases, sign-out, free month day | still works: a really signed-out phone loses the record | test/plan/r633-review.test.ts (sign-out, Restore purchases), test/plan/r1058FreeMonthAtSignIn.test.ts (free month day), test/plan/r899-apple-buy.test.ts (MettleUp Plus page) |
| pack.ts limit | backup file (download my data), restore from a file | still works: a backup file reads and restores | test/cloud/pack.test.ts (backup file), test/cloud/undoRestore.test.ts (restore from a file) |
| copySync.ts, copyLocal.ts | sign in on a new phone, start fresh, undo restore | still works: sign in on a second phone brings all back | test/cloud/cloudCopy.test.ts (sign in on a new phone), test/cloud/restoreChoice.test.ts (start fresh), test/cloud/undoRestore.test.ts (undo restore), qa/uat-rel-r1054-restore.yaml |
| accountWords.ts | account card, backup stopped card | still works: the backup line names the true reason | test/cloud/accountWords.test.ts (account card), test/cloud/r942BackupNeverSilent.test.ts (backup stopped card) |
| queuedWrites.ts, workoutDelete.ts | delete in History, coach delete, photos of a workout | still works: delete a workout | test/db/queuedWrites.test.ts (delete in History, photos of a workout), test/ai/deleteGuard.test.ts (coach delete) |
| prRebuild.ts | edit a past workout, restore, import, records from a day | still works: records after an edit | test/db/editPast.test.ts (edit a past workout), test/cloud/restoreRepairs.test.ts (restore), test/db/phase3ReviewFixes.test.ts (records from a day), test/tracker/reimport.test.ts (import) |
| activeWorkoutStore.ts (draft) | reopen in the middle of a workout, Finish, Discard, a past workout | still works: close the app in the middle of a workout | test/tracker (the draft tests: reopen in the middle of a workout, Finish, Discard, a past workout), qa/uat-rel-r700-life-b.yaml |
| planSync.ts at sign-in and sign-out | first day of the free month at sign-in | still works: a really signed-out phone loses the record | test/plan/r1058FreeMonthAtSignIn.test.ts (first day of the free month at sign-in) |
| importClockRepair.ts, linkFolderRepair.ts, importKeys.ts | Hevy import, Strong import, restore of an old backup | still works: import the same file again | test/tracker/reimport.test.ts (Hevy import), test/tracker/strongImport.test.ts (Strong import), test/cloud/restoreClockRepair.test.ts (restore of an old backup) |
| historyExport.ts, aiSummaryService.ts | spreadsheet file, gym's report, ask your own AI | still works: the spreadsheet with no sample data is the same, letter for letter | test/tracker/historyExport.test.ts (spreadsheet file), test/tracker/importExportPhase8.test.ts (gym's report), qa/uat-rel-f61-ask-ai.yaml (ask your own AI), qa/uat-d.yaml |

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member, signed in | the backup line as now | as now |
| Member with a too-long workout | the new line | save it as a spreadsheet |
| Paying member, sign-in not known | Plus stays open | as now |
| Really signed out | Plus of the account goes, as now | sign in |
| Sample data loaded | files and texts with own workouts only | as now |
| Offline | no change; nothing is cleared | as now |

## Other side

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| Member sends the report to the gym | desk | the report file | as now | 60 s |
| Member edits a workout on phone A | phone B | the workout | next bring-back | next app start |

## Truth and refresh
Plus: our server, then the store, then the kept record. The copy: the server by edit time. Records: worked out from the sets on the phone.

States that do not apply: no gym, request pending, plan of the gym expired (no gym part is touched).
