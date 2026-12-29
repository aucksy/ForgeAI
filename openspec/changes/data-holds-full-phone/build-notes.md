# Build notes: data-holds-full-phone (24 Dec 2026, worktree wt-mobile-crash, nothing committed)

## Written
- Code of 2.1 to 2.7, 3.1 and 3.2 (new: src/db/oneStep.ts). After the plan also: src/tracker/services/photoBackup.ts (`setPhotoBackupOn`, `togglePhotoBackup`) and src/plan/routineLimit.ts (`noteOwnRoutineUnqueued`); see "Open from build" in tasks.md.
- New tests: test/allOrNothing.test.ts, test/unreadAsEmpty.test.ts, test/db/allOrNothingReal.test.ts, test/tracker/failedReadChangesNothing.test.ts.
- New cases: test/lib/d46Outbox, test/cloud/accountWords, test/tracker/r947PhoneOff, test/tracker/healthR267 (2), test/cloud/cloudCopy (8). Stand-ins only: test/onboarding/demoSandbox, test/tracker/sessionEdit, test/cloud/slowReadsStop.
- Paper: 0.1, docs/system-map/features.json, PROGRESS.md, the gap register (2 rows), docs/changes/R-1132.json (the card is shared with saved-data-safe: this change is added to it, its gates are not ticked).
- Phone flows written, not run: uat-f4.yaml, uat-wp4b.sh, uat-rel-r942-backup-stopped.yaml, ios-r942-backup.yaml.

## Red on the old code, green after (small runner on the laptop, not vitest)
| Test | Old code | New code |
|---|---|---|
| test/db/allOrNothingReal.test.ts | 3 of 22; red: (a) to (f), (h) to (l), the undo | 22 of 22 |
| test/tracker/failedReadChangesNothing.test.ts | 2 of 23 | 23 of 23 |
| test/cloud/cloudCopy.test.ts | 49 of 57: the 8 new cases | 57 of 57 |
| test/tracker/healthR267.test.ts | 22 of 25: the 2 new cases and 1 runner limit | 24 of 25 (runner limit: mockRestore) |
| test/allOrNothing.test.ts | 1 of 4: rule 1 names the 5 places, rule 2 the 8 | 4 of 4 |
| test/unreadAsEmpty.test.ts | 1 of 3: names the 5 files | 3 of 3 |
| test/lib/d46Outbox.test.ts | 38 of 41 | 41 of 41 |
| test/cloud/accountWords.test.ts | 9 of 10 | 10 of 10 |
| test/tracker/r947PhoneOff.test.ts | (old case red on the new code) | 6 of 6 |

Green on the old code too: allOrNothingReal (f) with no close, (g) and (m); failedReadChangesNothing "no such column" and "a new member". They guard what is true today.

Neighbours green on the small runner: demoSandbox 17, slowReadsStop 13, slowRestoreStop 17, slowJobsStop 32, auditC3RoutinesReal 7, importsPacketCReal 11, phase4ReviewRound2Real 5, r1136GymPlansReal 13, deleteGuard 12, reviewE1rmLogReal 5, auditPhase5Body 33.
Red only by the limits of the small runner (toBeInstanceOf, toContainEqual, mockRestore, mockResolvedValueOnce, toThrow(class)), so the cloud must show them green: recordStart 15 of 16, queuedWrites 2 of 4 (both the same on the old code), sessionEdit 13 of 15, restoreRepairs 5 of 7, r721RoutineLimit 8 of 9, workoutPhotosReal 16 of 21, auditPhase5Fixes 28 of 29.

## Repairs after the code review (R1 to R8 in review.md)
- All 8 are repaired. New in prRebuild.ts, after design D1: `holdRecordsRebuild` answers `recordsDone(worked = true)` (false = the note stays) and leaves a note that waited before; `withRecordsNote(save, ids?)` stands around each transaction; `deleteInOneStep` keeps its note inside the delete's own queued job. New in healthConnect.ts: `removeWorkoutsFromHealth`.
- `exerciseIdsCreating` is one step for all new exercises, not one for each.
- Changed besides the files above: src/lib/outboxSenders.ts, src/onboarding/db/importSafety.ts, src/onboarding/db/dataActions.ts, src/app/import/index.tsx, test/tracker/v0281.test.ts.

| Test | Before the repairs | After |
|---|---|---|
| test/db/allOrNothingReal.test.ts | 26 of 43 (17 new cases red) | 43 of 43 |
| test/lib/d46Outbox.test.ts | 40 of 42 (R4, the name for R8) | 42 of 42 |
| test/cloud/cloudCopy.test.ts | 57 of 58 (R6) | 58 of 58 |
| test/tracker/healthR267.test.ts | 24 of 27 (2 for R8, 1 runner limit) | 26 of 27 (runner limit) |
| test/tracker/v0281.test.ts | 16 of 18 (R8, 1 on both) | 17 of 18 (the .xlsx case, red before too) |

- New cases that were green before the repairs too (they guard): an edit that cannot be saved, an edit with a phone store that does not write, a past workout with no close, a finished workout with no such exercise.
- Neighbours green: allOrNothing 4, unreadAsEmpty 3, failedReadChangesNothing 23, finishReal 5, editPast 9, emptyWorkoutMemoryReal 14, finishFirstWorkoutReal 3, finishFlow 28, draftUnread 26, demoSandbox 17, demoRemovalKeeps 4, importSafetyCarry 3, importsPacketCReal 11, auditC3RoutinesReal 7, v0290 21, slowReadsStop 13, slowRestoreStop 17, slowJobsStop 32, reviewE1rmLogReal 5, deleteGuard 12.
- Red on the small runner by its limits, so the cloud must show them: sessionEdit 13 of 15, recordStart 15 of 16, restoreRepairs 5 of 7, dataActions 33 of 37, writeQueue 11 of 14, demoRemovalLeave 1 of 2, startup 15 of 16, onboardingStore 28 of 30, auditC4ImportReal 0 of 1. The last six were not run on the sources of before the repairs.

## Still open
- 2.2, 2.3, 2.4, 2.5, 3.2 and 4.1 are written; they are not ticked, because a part of their proof can only be green in the cloud.
- No type check, no lint and no vitest ran. 5.1 to 5.6 are not started, except the text of the flows.
- Not covered by a case of its own: `undoAdded` in src/store/backupStore.ts (test/allOrNothing.test.ts reads it; its twin `undoRestore` has a real case), the log line of `afterReplace` and of `phoneAfterWorkout`.
