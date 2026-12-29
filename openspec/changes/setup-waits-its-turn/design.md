# Design

Read at 44c9a3ea3. Paths are under apps/mobile/src/. The same code runs on Android and iPhone.

## Impact map

| Touched part | Also used by | Check |
|---|---|---|
| D1 `exclusiveWrite` in completeOnboarding | join, sign in with a phone number, welcome back, the questions | still works: join, sign in with a phone number, welcome back and the questions make one profile and the whole exercise list |
| D1 in restore, undo and bring-back | restore from a file, restore from Drive, undo of a restore, sign in on a new phone | still works: restore from a file, restore from Drive, undo of a restore and sign in on a new phone bring the same workouts as before |
| D1 in erase, demo and import | Erase all data, Load demo data, Remove demo data, Hevy import | still works: Erase all data, Load demo data, Remove demo data and Hevy import end as before |
| D2 start-up step | first start, update of the app | still works: first start and update of the app open as before |

Panel, HQ, watch and website: not touched.

## Who sees what

| State | Sees |
|---|---|
| New member, verified, a small save at the same moment | the Workout tab |
| New member, verified, nothing else saves | the Workout tab, as before |
| The database stays busy for more than about 3 seconds | the questions with the sentence of today; nothing is half saved |
| Erase or demo load while a small save comes | the small save is refused at once, as before; it never lands after the erase |
| The phone is full | the answer of today, at once: only "locked" is tried again |
| Erase while a slow job waits | the job writes nothing (R-1132 stands inside the job, after the wait) |
| App closed during the wait | nothing was saved; the next start is as before |

## Other side

none: no server call, no page of the panel and no message changes. A member who joins shows in the panel the same and as fast as now.

## D1. The write place first
New `db/exclusiveWrite.ts`: `exclusiveWrite(task)`. It opens the big save as before. Then it runs one empty change, `UPDATE meta SET value = value WHERE 0`. SQLite must give this link the write place for it. When the answer is "database is locked", it waits and asks again: 30, 100, 250, 600, 1000 and 1000 ms (`db/locked.ts`). After that no other link can save, so the task can read and write in peace. The task runs one time.

Used by the 11 big saves that write: completeOnboarding, wipeDatabaseAndFiles, removeDemoData, prepareImportOverDemo (dataActions.ts), applyExclusive (copyLocal.ts), recordRestoreAnswer (restoreAsk.ts), importSnapshot (snapshot.ts), forceReseed (seed/index.ts), restoreSafetyCopy (importSafety.ts), the data step of restoreBackup (backupRestore.ts), restore and undoRestore (backupStore.ts, two places).

Not used by exportSnapshot: it only reads, and a reader is never refused. It also adds to a list outside the database.

## D2. The start-up step
The first big save of a start makes the tables, so there may be no `meta` table for D1. It writes the same rows each time, so the whole step is tried again.

## Not done: small saves that wait
The first build let `setMeta` wait too. The review showed with two real links that a mark of the old person could then land after "Erase all data", and an older mark after a newer one. So `setMeta` stays as it is.
