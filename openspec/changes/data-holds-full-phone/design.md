# Design

Code read on 24 Dec 2026 in branch build/train-3 (the newest app batch, not on main yet). All app paths are under apps/mobile/. Android and iPhone run the same code. The builder makes no decision. No server or database change. Frozen and not touched: src/engine/*, src/db/schema.ts. No signature in src/db/repos/* or src/services/* changes.

## D0. What the audit named and what is true today

| Find | Today in the code | In this change |
|---|---|---|
| C-67 | true: src/db/repos/workoutRepo.ts `deleteSession` has 2 deletes and src/db/queuedWrites.ts puts no transaction around them; records are cleared and rebuilt with no transaction, or after a commit with nothing that remembers them, at 10 callers; 9 more places of the same kind (D1) | D1 |
| D-87 | true: 16 reads in 6 files answer "nothing" when they fail (D2) | D2 |
| D-14, size limit | repaired: src/cloud/pack.ts `MAX_PACKED_CHARS` is 131,072 and a longer workout is named in Settings (saved-data-safe 2.1) | not planned |
| D-14, full phone | true: src/lib/deviceBudget.ts is imported by no file, and test/tracker/r947PhoneOff.test.ts holds it off on the owner's words of 10 Dec. A failed workout save has its own line (SaveProblemBanner). A failed scan for the account copy only writes a log line, and Settings goes on saying "saved" | D4 |
| C-46 | repaired for workouts, the only kind that is replaced and not merged: src/cloud/copyLocal.ts `applyInTransaction` keeps what THIS phone could store (saved-data-safe 2.2). src/cloud/copyPlan.ts still remembers the server's fingerprint, and copyLocal.ts writes over it. A phone with an older app keeps the fault until it updates; only a server change could stop that | not planned |

The open tasks 3.1, 3.2 and 6.1 of openspec/changes/saved-data-safe, its design parts D4 and D5, and its requirements "Deletes and record repairs are all or nothing" and "A failed read changes nothing" move into this change. Task 0.1 takes them out there, so nothing is built twice. Its task 4.1 (own workouts only) stays there.

## D1. All or nothing (C-67)

New file `src/db/oneStep.ts`, the whole file:
```ts
/**
 * Run `fn` in ONE transaction and give its answer back: all of its writes are kept, or none (audit C-67).
 * Call it INSIDE a queued job (db/writeQueue.ts), never inside another transaction. It never queues by itself:
 * a job that queues waits for itself for ever, and then every save of the app waits.
 * An error of `fn` comes out as it was: expo-sqlite's own ROLLBACK can throw and hide it.
 */
import { getDb } from '@/db';

export async function inOneStep<T>(fn: () => Promise<T>): Promise<T> {
  let out!: T;
  const first: { is: boolean; e?: unknown } = { is: false };
  try {
    await getDb().withTransactionAsync(async () => {
      try {
        out = await fn();
      } catch (e) {
        first.is = true;
        first.e = e;
        throw e;
      }
    });
  } catch (e) {
    throw first.is ? first.e : e;
  }
  return out;
}
```

`inOneStep` keeps the first error. expo-sqlite 56.0.6 (src/SQLiteDatabase.ts:140-149) runs `await this.execAsync('ROLLBACK')` in its catch before it throws again. After "disk is full" SQLite can end the transaction by itself; then that ROLLBACK throws "no transaction is active" and hides the first error. That a phone really does this is suspected, task 5.2 shows it.

**A note that stays until the work is done.** New export in src/lib/outbox.ts, below `keepOutbox`:
```ts
/**
 * Work that was kept BEFORE it was tried is done now: `rest(old)` gives what is still to do, null = nothing (the item goes).
 * No item = nothing happens. Never throws: an item that stays is only done once more.
 */
export async function settleOutbox(kind: string, key: string, rest: (old: unknown) => unknown): Promise<void> {
  try {
    await locked(async () => {
      const list = await read();
      const i = list.findIndex((x) => x.kind === kind && x.key === key);
      if (i < 0) return;
      const left = rest(list[i].data);
      if (left == null) list.splice(i, 1);
      else list[i] = { ...list[i], data: left };
      await write(list);
    });
  } catch (e) {
    console.warn(`[ForgeErr] outbox: could not settle ${kind}`, e);
  }
}
```

**Records**, src/tracker/services/prRebuild.ts. `deleteSessionRow` is `deleteSession` of '@/db/repos/workoutRepo'; `deleteSession` stays the import of '@/db/queuedWrites'.
```ts
/** Stands for "each exercise with sets": the note before a restore, whose exercises are not known yet. */
export const EVERY_EXERCISE = '*';
/** Rebuilds that run now, by exercise: the end of one never takes the note of another away. */
const running = new Map<string, number>();
function begin(ids: readonly string[]): void {
  for (const id of ids) running.set(id, (running.get(id) ?? 0) + 1);
}
/** Ends a run; the ids that no other run holds. */
function end(ids: readonly string[]): string[] {
  const free: string[] = [];
  for (const id of ids) {
    const n = (running.get(id) ?? 1) - 1;
    if (n > 0) running.set(id, n);
    else {
      running.delete(id);
      free.push(id);
    }
  }
  return free;
}
/** Keep a records rebuild for later (the outbox tries it by itself). Never throws. */
export async function keepRecordsRebuild(ids: readonly string[]): Promise<void> {
  const list = [...new Set(ids)];
  if (list.length > 0) await keepOutbox(RECORDS_REBUILD_KIND, 'all', { ids: list }, { merge: mergeExerciseIds });
}
function settleRecords(done: readonly string[]): Promise<void> {
  const gone = new Set(done);
  return settleOutbox(RECORDS_REBUILD_KIND, 'all', (old) => {
    const ids = exerciseIdsOf(old).filter((id) => !gone.has(id));
    return ids.length > 0 ? { ids } : null;
  });
}
/** One step for each exercise. INSIDE a queued job, never inside a transaction. */
async function rebuildEach(ids: readonly string[]): Promise<void> {
  for (const id of ids) await inOneStep(() => reconcilePrsForExercises([id]));
}
/** Before sets come in from elsewhere: a note to rebuild every record waits until the answer is called. */
export async function holdRecordsRebuild(): Promise<() => Promise<void>> {
  begin([EVERY_EXERCISE]);
  await keepRecordsRebuild([EVERY_EXERCISE]);
  return () => settleRecords(end([EVERY_EXERCISE]));
}
```
- `rebuildRecordsSoon(ids, run = enqueueWrite)` returns `Promise<boolean>` (true = done now; true for an empty list): `begin(list)`; `await keepRecordsRebuild(list)`; `await run(() => rebuildEach(list))`; `const free = end(list)`, also after a failure; done = `await settleRecords(free)` and true; failed = the log line of today and false, and the note stays. It never throws. The app can close at any moment: the note is there before the first change.
- `sendRecordsRebuild`: `EVERY_EXERCISE` in the list becomes `SELECT DISTINCT exercise_id FROM set_entries WHERE is_warmup = 0`, read inside the job; then `enqueueWrite(() => rebuildEach(...))`. It keeps NO new note: the outbox holds the item until the send ends, and a second note during the send gets a new id and would be sent again and again.
- One step for each exercise, not one for the whole list: the time in which a close can undo work stays short (one exercise, some milliseconds), and a close in a list of 100 keeps what is ready. All steps run in one queued job, as today, so the member's next save waits no longer than today by much: a workout that leads in two exercises is looked at two times.

| File | Function | Change |
|---|---|---|
| src/tracker/services/prRebuild.ts | `reconcileRecordStartsForSession`, `reconcileAllRecordStarts` | after the read: `await rebuildRecordsSoon(ids)`. A failed read (not "no such column"): log it and `await keepRecordsRebuild([EVERY_EXERCISE])`. They never throw |
| src/tracker/store/activeWorkoutStore.ts | the save of a past workout (:2299-2304) | `const reconciled = await rebuildRecordsSoon(ids);` in place of the `try`: the note is written right after the save, before the records job |
| src/tracker/db/sessionEdit.ts | `saveSessionEditsUnqueued` (:127-136), which today works the records out AFTER its commit | `return { reconciled: await rebuildRecordsSoon(affected, (job) => job()) };` in place of the `try`. `(job) => job()` because it stands in a queued job already; a queue there would wait for ever |
| src/backup/backupRestore.ts | `restoreWithProfile`, part "2. The database" | `const recordsDone = await holdRecordsRebuild();` right before the `try` with the queued job; `await recordsDone();` right after `await rebuildRecordsSoon(ids)`. An error on the way leaves the note: it costs one extra rebuild |
| src/cloud/copySync.ts | `bringBackCopy` | the same hold before `ownWrite`; `await recordsDone()` before the return for `!applied`, and after the records part |

`reconcilePrsForExercises(` stays inside a transaction already in src/tracker/db/recordStart.ts and src/tracker/db/exerciseManage.ts (they call `rebuildRecordLog`).

**The delete.**
- src/db/queuedWrites.ts `deleteSession`: `return enqueueWrite(() => inOneStep(() => deleteSessionRow(...args)));`
- src/tracker/services/prRebuild.ts:
```ts
/** Delete a workout and put the records right in ONE step. When only the records fail: the delete alone, records later. */
export async function deleteInOneStep(sessionId: string, exerciseIds: readonly string[]): Promise<{ recordsCatchUp: boolean }> {
  try {
    await enqueueWrite(() =>
      inOneStep(async () => {
        await deleteSessionRow(sessionId);
        await reconcilePrsForExercises([...new Set(exerciseIds)]);
      }),
    );
    return { recordsCatchUp: false };
  } catch (e) {
    console.warn('[ForgeErr] delete: the records step failed; the workout is deleted without it', e);
  }
  // Kept BEFORE the delete: a close between the two costs one extra rebuild, never a wrong record.
  await keepRecordsRebuild(exerciseIds);
  await deleteSession(sessionId);
  return { recordsCatchUp: true };
}
```
- src/tracker/services/workoutDelete.ts: `DeleteDeps.deleteSession` becomes `(sessionId: string, exerciseIds: string[]) => Promise<{ recordsCatchUp: boolean }>`, its real value is `deleteInOneStep`; `reconcile` leaves `DeleteDeps`. `deleteWorkout`:
  1. `exerciseIds` fails: `console.warn('[ForgeErr] delete: the exercises of the workout could not be read; nothing is deleted', e)` and `return { deleted: false }`.
  2. `let recordsCatchUp = true;` then in the `try`: `recordsCatchUp = (await deps.deleteSession(sessionId, exerciseIds)).recordsCatchUp;`. The `catch` with `stillThere` stays as it is.
  3. `afterDelete` and `removePhotos` stay as they are, after the delete.
  4. `return { deleted: true, recordsCatchUp };`
  The header comment says the new order: delete and records in one step, then Health Connect and the widgets.
- `deleteSessionAndReconcile` (the coach's delete): the read, then `await deleteInOneStep(sessionId, exerciseIds)`, then `phoneAfterDelete`. Name and signature stay.

**One-time record repairs**, src/tracker/services/prRebuild.ts: for each exercise its own step, the mark after the last one, as `fixLighterSetE1rmRecords` does today.
- `fixSingleE1rmRecords`: `inOneStep` with the UPDATE for that one exercise (`AND exercise_id = ?`) and `reconcilePrsForExercises([id])`.
- `fixLongSetE1rmRecords`: `inOneStep(() => rebuildRecordLog(id))`.

**The other places of the family**

| File | Function | Change |
|---|---|---|
| src/store/backupStore.ts | `undoAdded` | the 2 loops in one `inOneStep`, after `stopIfErased(mark)` |
| src/backup/backupRestore.ts | `undoRestore` | the same |
| src/cloud/copyLocal.ts | `clearCopyTables` | the 3 deletes in one `inOneStep` inside the queued job |
| src/tracker/db/routineRepo.ts | `duplicateRoutine`, `duplicateRoutineTo` | `serialize(() => inOneStep(() => duplicateRoutineUnqueued(...)))`; in `duplicateRoutineTo` the folder is made inside the step too |
| src/tracker/db/routineRepo.ts | `createRoutineFromWorkout` | `defaultRangesFor` first; then one `serialize(() => inOneStep(...))` that calls `createRoutineUnqueued` and the new `syncRoutineRows(dayId, items, defaults)`. `syncRoutineRows` is the present body inside the transaction of `syncRoutineToWorkout`, moved as it is; `syncRoutineToWorkout` calls it inside its transaction |
| src/tracker/services/hevyImport.ts | `exerciseIdsCreating` | first line: `const before = readIds(await getMeta(GUESSED_TYPE_KEY));`, before anything is made, so a failed read makes nothing and "Nothing was changed" is true (its caller has no `try` around this call). In the loop `createExercise`, its UPDATE and, when the type is a guess, `setMeta(GUESSED_TYPE_KEY, ...)` with `before` and all guesses so far stand in one `enqueueWrite(() => inOneStep(...))`; the block after the loop goes. Its one caller (routineImport.ts `saveLinkedRoutines`) stands in no queued job: a few lines later it calls `saveImportedFolder`, which queues by itself |
| src/tracker/services/hevyImport.ts | `runImport` | the 2 `setMeta` right after the transaction (`TIMED_BACKFILL_KEY`, `GUESSED_TYPE_KEY`) move inside it, after `writer.finish()`, with no `.catch`. The block after the import: `reconcileAllRecordStarts()` never throws now; the `.catch` around the module logs `[ForgeErr] import: the records step could not start` |
| src/onboarding/store/onboardingStore.ts | the fill of an empty exercise list | `await inOneStep(() => fillEmptyExerciseLibrary(getDb()))`: a list that is half full is never filled again |
| src/tracker/phone/healthConnect.ts | `removeWorkoutFromHealth` | the note first, as a send does since R-267: `keepOutbox(HEALTH_DELETE_KIND, 'all', { ids: [sessionId] }, { merge: mergeIds })` before `n.healthDelete`; after a good removal `settleOutbox` takes this id out; a refusal or an error only logs, the note stays |

Health Connect's other writes are right: a finished workout is on the "owed" list before it is sent, weigh-ins are read into the phone in one transaction, and both can run again.

Left as they are, with the reason: `saveFirstRoutine` (it has its own "Try again" that fills the same routine, F438), the guide that makes a first folder (each step is seen and can be done again), `mergeExercise`'s hidden list and the library sync's mark after their transaction (a second run changes nothing).

## D2. A failed read changes nothing (D-87)

| File | Read | Change |
|---|---|---|
| src/tracker/services/importClockRepair.ts | `CLOCK_REPAIR_KEY` (2 times), `ORIGINALS_KEY` | no `.catch`. A throw leaves the mark clear and the transaction undoes all |
| src/tracker/services/linkFolderRepair.ts | `LINK_REPAIR_KEY` (2 times), `ROUTINE_MARKS_KEY` | no `.catch` |
| src/tracker/db/importKeys.ts | `originalStarts`: `getMeta(KEY)` | no `.catch` |
| src/tracker/services/hevyImport.ts | `knownWorkouts`: the title read and `originalStarts()`; `runImport`: `TIMED_BACKFILL_KEY`, `GUESSED_TYPE_KEY`; `exerciseIdsCreating`: `GUESSED_TYPE_KEY`, read once before the loop (D1) | no `.catch`. The preview or the import fails before it writes and shows the error that it shows today |
| src/tracker/services/routineMerge.ts | `ROUTINE_MARKS_KEY` in `saveImportedFolder` | no `.catch`: the merge stops before it writes |
| src/tracker/services/prRebuild.ts | `exercisesWithRecordStart`, `reconcileRecordStartsForSession`, `reconcileAllRecordStarts` | the catch answers `[]` only when the message matches `/no such column/i`. Else `exercisesWithRecordStart` throws, and the other two log it and keep a note for every exercise (D1) |

In `hevyImport.ts` `previewImport`, `.catch(() => 0)` after the repair gets the log line below; the preview goes on, and `runImport` runs the repair again and fails before it writes. `src/tracker/services/photoBackup.ts` `isPhotoBackupOn` stays, with the comment `// unread-ok: this run is skipped, nothing is deleted, the next run asks again` in the line above.

Log lines, one form: `console.warn('[ForgeErr] start-up repair: <name> failed (tries again next start)', e)`. Places and names: src/onboarding/store/onboardingStore.ts `openAndUpgrade`: "history index", "single record fix", "long-set record fix", "imported times", "linked folders"; src/store/backupStore.ts `afterReplace`: "imported times"; `previewImport`: "imported times". They never stop the start. src/tracker/phone/phoneSync.ts `phoneAfterWorkout`: the quiet `.catch` around `reconcileRecordStartsForSession` logs `[ForgeErr] records after a workout`.

What a member with imported workouts loses today when the mark is unread two times in a row: a workout of 21:00 in India moves to 15:30, and the next import of the same file does not know it any more and adds it again.

## D3. The two tests that read every file

**`test/allOrNothing.test.ts`** (1.1). It reads each .ts and .tsx file under src, without src/engine, src/db/seed and src/db/schema.ts. Comments are taken out with `/\/\*[\s\S]*?\*\//g` and `/(^|\s)\/\/[^\n]*/g`. The text is cut at each match of `/^(?:export )?(?:async )?function (\w+)|^(?:export )?const (\w+)/gm`; a part goes from behind the name to the next cut.

Rule 1, function parts only. First each transaction block is cut out: from `/\b(?:withTransactionAsync|withExclusiveTransactionAsync|inOneStep)(?:<[^>]*>)?\(/` to its closing bracket (brackets are counted), and `ONE_STEP()` stands in its place. So a write beside a transaction counts, and the writes inside it do not.
- Write: `/\b(?:runAsync|execAsync|setMeta|createExercise|deleteSession|deleteSessions|deleteSessionRow|checkAndRecordPrs|createRoutine|syncRoutineToWorkout|ONE_STEP)\(/g`
- Loop: `/\b(?:for|while) \(/`
- A hit: 2 or more writes, or 1 write with a loop before it.

Each hit stands in the table `ALLOWED` of the test (file, function, reason). A hit that is not in the table is red with the text "<file> <function> writes more than once outside one step: use inOneStep (src/db/oneStep.ts)". A table line with no hit is red too, so the list only gets shorter.

Rule 2, all parts, also const ones such as the workout store. `reconcilePrsForExercises(` stands only in prRebuild.ts `deleteInOneStep`, `rebuildEach`, `fixSingleE1rmRecords`; `rebuildRecordLog(` only in prRebuild.ts `reconcilePrsForExercises`, `fixLongSetE1rmRecords`, `fixLighterSetE1rmRecords`, exerciseManage.ts `mergeExercise` and recordStart.ts `setRecordsFrom`. Any other place is red with "use rebuildRecordsSoon".

Rule 3: src/db/oneStep.ts and the function `rebuildEach` hold no `enqueueWrite`.

What it can and cannot see (said in its header): on the code of 24 Dec 2026 rule 1 names 5 places (`undoRestore`, `undoAdded`, `clearCopyTables`, `createRoutineFromWorkout`, `runImport`) and rule 2 names 8 (`saveSessionEditsUnqueued`, `rebuildRecordsSoon`, `sendRecordsRebuild`, `reconcileRecordStartsForSession`, `reconcileAllRecordStarts`, `deleteSessionAndReconcile`, `realDeps` of workoutDelete.ts, `useActiveWorkout`). It does not see a wrong order, a call that ends in another file, or the steps inside the store; those are proven on the real test database (1.3).

`ALLOWED` after this change, 85 lines; each was read on 24 Dec 2026. T = its caller holds the transaction. A = a second run gives the same result, or it writes marks only, or each round of its loop is one whole step. B = one write in each call (two branches, a list of columns, or a loop that ended before). Q = test builds only. O = off or old, see the note.

| File | Functions | Reason |
|---|---|---|
| ai/tools.ts | logWorkoutCore | O: the coach is switched off; make it one step before it is switched on |
| app/qa-backup.tsx | hasBackupStandIn | Q |
| lib/whatsNew.ts | qaForgetWhatsNew | Q |
| backup/backupRestore.ts | setMetaTx, wipeForReplace, restoreInTransaction | T |
| backup/backupRestore.ts | restoreWithProfile | B |
| cloud/account.ts | adoptSignIn, forgetAccountHere | A |
| cloud/copyLocal.ts | initCloudCopySchema, markSent, markFailed | A |
| cloud/copyLocal.ts | remember, forget, queueOps, forgetCopiedState, applyInTransaction, ensureExercise, deleteWorkout, deleteFolder, applyOne, applyEmptyWorkout, applyRoutineFrom, removeOne | T |
| cloud/copySync.ts | scanCopy, drainOnce, bringBackCopy, copyOnce, restoreMarks, restoreGoesFirst, watchCloudCopy | A |
| cloud/restoreAsk.ts | resumeRestoreAsk | A |
| cloud/snapshot.ts | batchInsert, replaceAllInTransaction | T |
| cloud/under18Run.ts | runUnder18Job | A |
| db/index.ts | initDb | A |
| db/repos/prRepo.ts | upsertSessionPr | B |
| db/repos/userRepo.ts | updateProfile | B |
| db/repos/workoutRepo.ts | addSets, deleteSession, deleteSessions | T |
| lib/appUpdate.ts | findReleaseNews | B |
| onboarding/db/catalog.ts | insertExerciseCatalog | T (since the fill of D1) |
| onboarding/db/dataActions.ts | stripDemo, wipe | T |
| onboarding/db/dataActions.ts | loadDemoData | A |
| onboarding/db/dataActions.ts | isDemoData | O: only an app from before version 0.20 gets there |
| onboarding/db/importSafety.ts | writeDemoMeta | T |
| onboarding/db/memberSchema.ts | initMemberSchema | A |
| onboarding/welcomeBackMark.ts | finishWelcomeBack | A |
| shop/termsTickRun.ts | runTermsCheck | A |
| shop/useTermsAgreement.ts | saveTermsAgreed | A |
| tracker/catalog/catalogSync.ts | insertCatalogEntries, applyCatalogSync | T |
| tracker/catalog/catalogSync.ts | syncExerciseCatalog | A |
| tracker/db/bodyEntries.ts | saveDayEntries | B |
| tracker/db/exerciseManage.ts | rebuildRecordLog | T |
| tracker/db/exerciseManage.ts | mergeExercise | A |
| tracker/db/folderRepo.ts | insertRoutines | T |
| tracker/db/historyIndexes.ts | ensureHistoryIndexes | A |
| tracker/db/importWrite.ts | legacyImportWriter, fastImportWriter | T |
| tracker/db/routineRepo.ts | duplicateRoutineUnqueued, syncRoutineRows | T |
| tracker/db/routineRepo.ts | ensureActivePlanId | O: no app code calls it |
| tracker/db/trackerSchema.ts | initTrackerSchema, ensureTrainingChanges | A |
| tracker/db/trackerSets.ts | addSetsWithMeta | T |
| tracker/db/workoutPhotoRepo.ts | initWorkoutPhotoSchema, deleteOrphanWorkoutPhotoRows | A |
| tracker/phone/healthRead.ts | readOnce | B |
| tracker/services/balanceCheck.ts | moveOldQuiet | B |
| tracker/services/exerciseMedia.ts | clearMissingExerciseMedia | A |
| tracker/services/hevyImport.ts | exerciseIdsCreating | A |
| tracker/services/linkFolderRepair.ts | repairLinkFolders | B |
| tracker/services/photoBackup.ts | syncNow | B |
| tracker/services/photoBackup.ts | relinkNow | A |
| tracker/services/prRebuild.ts | reconcilePrsForExercises | T |
| tracker/services/prRebuild.ts | rebuildEach, deleteInOneStep, fixSingleE1rmRecords, fixLongSetE1rmRecords, fixLighterSetE1rmRecords | A |
| tracker/services/saveFirstRoutine.ts | saveFirstRoutine | A |
| tracker/store/activeWorkoutStore.ts | persistDraft | B |

**`test/unreadAsEmpty.test.ts`** (1.2, moved from saved-data-safe 6.1). Same files. Hit 1: `/(getMeta|getStoredAccount|getItem|getAllAsync|getFirstAsync|originalStarts)\b[^;]*?\.catch\(\s*\(?[^)=]*\)?\s*=>\s*(null|false|undefined|\[\]|0|'')/g`. Hit 2: a function part that calls `getStoredAccount(` or `getMeta(` and holds `catch` with a block that has `return null`, `return false`, `return undefined` or `return []`. A hit needs `// unread-ok: <reason>` in its line or in the line above. The hits left after 2.4 and 2.5 are counted once and written in the test as one number for each file; a higher number is red, a lower one is red with "write the lower number". One more case holds the old lines of importClockRepair.ts, linkFolderRepair.ts and importKeys.ts as text and expects a hit for each.

## D4. Settings tells the truth on a full phone (D-14)

- `src/cloud/copySync.ts`: `scanCopy` uses `inOneStep` in place of `db.withTransactionAsync`, so "full" is not hidden. New beside `readOffline`:
  - `let scanFailed: 'full' | 'other' | null = null;` In memory only: each app start scans again.
  - `const SCAN_ROOM_BYTES = 30 * 1024 * 1024;` Why 30 MB: the app already asks for 30 MB of spare room before it restores a backup (backupRestore.ts `RESTORE_SPARE_BYTES`), and a scan writes less than a restore (the changed workouts, two times: the waiting list and SQLite's own log).
  - `export async function scanFailure(e: unknown): Promise<'full' | 'other'>`: 'full' when `isStorageFull(e)` ('@/components/saveProblemStore'), or when `await readFreeBytes()` ('@/lib/deviceBudget') is a number under `SCAN_ROOM_BYTES`; else 'other'. The second test is for a COMMIT that fails: its error comes from expo-sqlite, not from `fn`, and its ROLLBACK can still hide it.
  - `export async function noteScanFailure(e: unknown): Promise<void>`: `scanFailed = await scanFailure(e);`.
  - In `scanCopy` the two awaited steps (`initCloudCopySchema` and the queued job) stand in a `try`; the `catch` awaits `noteScanFailure(e)` and throws the same error. After them: `if (plan) scanFailed = null;` (a scan that did not look, for sample data or nobody signed in, says nothing).
  - `export function onCopyEnded(cb: () => void): () => void`: a Set of listeners, told in the `finally` of `copyNow` after `current = null`; a listener that throws is logged.
- `CopyStatus` gets `scanFailed: 'full' | 'other' | null`; `copyStatus()` returns it.
- `src/cloud/accountWords.ts`: `ACCOUNT_WORDS.phoneFull = "Your phone's storage is full, so your newest changes are not saved to your account yet. Free some space on this phone, and MettleUp tries again by itself."`. `copyStatusLine` takes `scanFailed?: 'full' | 'other' | null`: after the `s.full` line, `if (s.scanFailed === 'full') return ACCOUNT_WORDS.phoneFull` with " Last saved: {when}." behind it when `lastAt` is there; right after the `mergePending` block, `'other'` answers `ACCOUNT_WORDS.notCopiedYet` with the same ending.
- `src/store/accountStore.ts`: `export function followCopyStatus(): () => void { return onCopyEnded(() => void useAccount.getState().refreshStatus()); }`. `src/components/settings/AccountCard.tsx`: its `useFocusEffect` callback ends with `return followCopyStatus();`. Today the line is read only when the page opens; with this it also changes while the page stays open.
- `test/tracker/r947PhoneOff.test.ts`: its last case and the header line say: deviceBudget is imported by src/cloud/copySync.ts only, androidBackupFit by no file. The clip switch and its cases stay.
- Test builds, `src/app/qa-backup.tsx`, only inside `hasBackupStandIn()`, new parameter `room`; with it the `lost` part does not run:
  - `room=write`: `enqueueWrite(() => inOneStep(() => setMeta('qa_room', 'x'.repeat(2_000_000))))`; an error logs `[QA] full phone: ${await scanFailure(e)} (${message})`; no error empties the key and logs `[QA] full phone: no error`.
  - `room=show`: first `await haltCopyAndWait()`, then the sign-in mark is emptied, the stand-in account is stored when there is none, then `await noteScanFailure(new Error('database or disk is full'))`, all before `router.back()`. The halt is needed: the link brings the app to the front, a copy starts 1 second later, its scan works and takes the line away before the picture.
  - A link with no `room` calls `setCopyPaused(false)` first, so the last `lost=0` of a flow starts the copy again. Both functions exist in copySync.ts and do not change.
  - `src/backup/backupCoverage.ts`: `qa_room: 'QA builds only: a big write on a full phone (app/qa-backup.tsx)',`.
- `src/components/settings/sendFirst.ts` (the check before "Start over") stays: `hasUnqueuedChanges` reads by itself and warns already.

Source of truth: the scan of this phone. The line is read when Settings opens and at the end of each copy. A copy starts by itself 1 second after the member comes back to the app, so after she freed some space the line is right with no tap.

## D5. Not in this change

The early line for a phone that is almost full ("Your phone's storage is almost full...") waits for the owner's look at a picture (R-947, 9 and 10 Dec 2026). Nothing of it is built here, not even switched off.

## Words

The one new sentence was written with the member-words rules (complete sentences, the next step named). The style check by Gemini did not run: its credit is used up (error 402, 24 Dec 2026).

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| src/tracker/services/workoutDelete.ts, prRebuild.ts `deleteInOneStep` | delete a workout | still works: delete a workout | test/onboarding/demoSandbox.test.ts, test/db/workoutPhotosReal.test.ts, new test/db/allOrNothingReal.test.ts |
| prRebuild.ts `deleteSessionAndReconcile` | coach delete card | still works: delete a workout (coach delete card) | test/ai/deleteGuard.test.ts, flow uat-rel-r795-coach-delete-card |
| prRebuild.ts `rebuildRecordsSoon`, src/tracker/db/sessionEdit.ts | records after an edit | still works: records after an edit | test/tracker/recordStart.test.ts, test/db/reviewE1rmLogReal.test.ts |
| prRebuild.ts `exercisesWithRecordStart` | start records fresh | still works: start records fresh | test/tracker/recordStart.test.ts |
| prRebuild.ts repairs, src/store/backupStore.ts, src/backup/backupRestore.ts | restore a backup, undo a restore | still works: restore a backup and undo it | test/cloud/restoreRepairs.test.ts, test/cloud/slowRestoreStop.test.ts, flow uat-rel-r1054-restore |
| src/lib/outbox.ts `settleOutbox` | Health Connect removals, records that wait | still works: Health Connect and the waiting list; records that wait are sent as now | test/lib/d46Outbox.test.ts (Health Connect, records), test/tracker/healthR267.test.ts |
| src/tracker/services/hevyImport.ts, src/tracker/db/importKeys.ts | import from Hevy or Strong, routines from a link | still works: import the same file again; a link brings its routines | test/db/importsPacketCReal.test.ts, test/db/phase4ReviewRound2Real.test.ts, flow uat-d |
| src/tracker/services/routineMerge.ts | gym folder update | the marks of a folder cannot be read; else the gym folder update is as now | test/db/r1136GymPlansReal.test.ts |
| src/tracker/db/routineRepo.ts | duplicate a routine, save a workout as a routine | still works: duplicate a routine; save a workout as a routine | test/db/auditC3RoutinesReal.test.ts, test/plan/r721RoutineLimit.test.ts |
| src/cloud/copyLocal.ts `clearCopyTables` | sign in with another account, erase the phone, under-18 delete | still works: sign in with another account; erase and under-18 delete call the same function | test/cloud/cloudCopy.test.ts, test/cloud/slowJobsStop.test.ts (erase, under-18) |
| src/cloud/copySync.ts, accountWords.ts | Settings backup line, sign in on a second phone | still works: sign in on a second phone; the backup line in Settings | test/cloud/accountWords.test.ts, test/cloud/cloudCopy.test.ts, test/cloud/slowReadsStop.test.ts, flow uat-rel-r942-backup-stopped |
| src/lib/deviceBudget.ts | exercise clips switch | still works: exercise clips | test/tracker/r947PhoneOff.test.ts, test/lib/deviceBudget.test.ts |
| src/onboarding/store/onboardingStore.ts | app start, the exercise list | still works: app start; the exercise list is full | test/db/phase3ReviewFixes.test.ts, flow ios-full-workout (app start) |

## Who sees what

| Member state | Sees | Can do |
|---|---|---|
| New member, first start | nothing new; the repairs find nothing | as now |
| Returning member, signed in, enough space | nothing new | as now |
| Signed in, full phone | the new line in Settings; the bar when a workout cannot be saved, as now | free some space; the app tries again by itself |
| Signed out, full phone | the sign-in card as now; the bar when a workout cannot be saved | free some space |
| Phone almost full | nothing new | as now |
| Offline or slow network | deletes and imports work on the phone; Settings names the internet, as now | as now |
| App closed in the middle of a delete or a repair | the state from before the step | do it again |
| Second phone with an older app version | its own old behaviour | update the app |
| Older app version on this phone | no change until the update | update the app |
| iPhone | the same as Android | the same as Android |
| Member with sample data | the same as now | as now |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| A member deletes a workout | the account copy, her second phone and Health Connect | the workout is gone there too | the copy, as now | some seconds with internet; the second phone at its next copy |
| A full phone stops the copy | the member | the line in Settings | Settings | at the end of the copy, also while Settings is open |
| A repair fails at the start | the MettleUp team | one line in the app's log | the log that comes with a report from the phone | with that report |

The gym desk, trainers and HQ see nothing different: no gym screen reads these records or marks.
