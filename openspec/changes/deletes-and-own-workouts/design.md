# Design

Copied on 25 Dec 2026 from openspec/changes/saved-data-safe, where this part was planned and read by a critic. The code has changed since then: read each file again before the build, and correct this page first.

<!-- from design.md -->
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
