# Verify: data-holds-full-phone

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker, 29 Dec 2026 00:46 IST, built nothing

Unit = cloud check run 52273798018, job mobile (green). Real = test/db/allOrNothingReal.test.ts (43 tests, real test database). Failed = test/tracker/failedReadChangesNothing.test.ts (23). Copy = test/cloud/cloudCopy.test.ts (63). Round = Android run 52311252438; pictures in verify-088/pics-E.

| Scenario | Grade | Proof |
|---|---|---|
| still works: delete a workout | PARTLY | Round, uh-08-delete-question and uh-09-calendar-after-delete (1 Nov is empty again); Real (k) records right; Health in healthR267. Photos and widgets after a delete not opened |
| still works: app start | PASS | Failed, "... fails: one log line names it, and the app opens" (5 repairs) |
| the app closes in the middle of a delete | PASS | Real (k) "the app closes after the delete and before the records" |
| the delete itself fails | PARTLY | Real (a): workout, sets, records stay. The message "Could not delete this workout. It is still here." is only read in the code |
| only the records step fails | PARTLY | Real (b) and (c): deleted, records come later. The app does NOT say so: useWorkoutActions.ts reads only `deleted`, never `recordsCatchUp` |
| the exercises of the workout cannot be read | PARTLY | Real (a) "cannot be read: nothing is deleted". Message only read in the code |
| offline | PARTLY | The delete runs on the phone's own database in Real. "It leaves the account at the next copy" was not read in a test |
| the app closes right after a restore | PASS | Real (f) "a restore: every exercise gets its records after the next start" and "a bring-back from the account" |
| the app closes right after an edit | PASS | Real (e) "an edited workout: the other workout gets its record after the next start" |
| the records step of an import fails | PASS | Failed, "the records step of an import cannot read its list": workout stays, log line, note waits |
| the app closes during a record repair | PASS | Real (d), singles and long sets: old records stay, no mark, the second run ends it (the stop is an error, not a real close) |
| a returning member with an old backup | PARTLY | Real (d) and (f): the next start ends it. But after a close in a restore the records are empty until the waiting work has run (Real (f) shows none at that moment) |
| a past workout is saved and its records fail | PASS | Real (e) "a past workout of an exercise that counts from a day": saved, records right later |
| no save waits for ever | PASS | Real (m), 5 second limit |
| a routine copy stops half way | PASS | Real (i) "a routine copy and a routine from a workout: all exercises, or no routine" |
| a new exercise from a link stops half way | PASS | Real (i) "a new exercise from a link" and "two new exercises" |
| the exercise list is filled half way | PASS | Real (i) "the fill of an empty exercise list stops half way" |
| Health Connect is not told | PASS | Unit healthR267 "the app closes while Health Connect is asked" |
| the undo of a restore stops half way | PARTLY | Real "the undo of a restore stops half way": 2 of 2 photos still listed. A second "Undo" is not in the test |
| the done mark of the imported times cannot be read | PASS | Failed, "the done mark is unread one or two times" |
| the first starts cannot be read | PARTLY | Failed, "the same file again while the first starts are unread: nothing is added". The error on the import screen was not seen |
| a link with new exercises | PARTLY | Failed, "a link with a new exercise while the list of guessed types is unread". The words on the screen were not seen |
| the marks of a folder cannot be read | PASS | Failed, "a folder is updated while the notes about own edits are unread" and "linked folders" |
| each repair leaves a trace | PARTLY | Failed, 5 repairs at the start. The log line after a restore has no test (build-notes.md says so too) |
| a new member | PASS | Failed, "a new member: each repair writes its mark and moves nothing" |
| the phone is full | PASS | Round, rel-r947-storage-full (exact words); real full phone, part uf4: "[QA] full phone: full"; Copy, "the error names the storage" |
| the copy cannot start for another reason | PASS | Copy, "another error: other" = "...saved on MettleUp in a moment." with "Last saved" |
| the phone hides the reason | PASS | Copy, "its error is hidden, 29 MB free" = full, 31 MB = other |
| space again | PASS | Copy, "space again while Settings stays open: the line changes by itself" |
| signed out on a full phone | OPEN | No test and no picture found |
| still works: records after an edit | PARTLY | Real (m): the edit answers that the records are done. The new record at once was not read in a test or picture |
| still works: import the same file again | PASS | Round, 150-reimport-preview ("All 12 workouts are already here"); unit importsPacketCReal "nothing is doubled". Hevy; Strong not opened |
| still works: restore a backup and undo it | PASS | Unit slowRestoreStop "everything arrives, and Undo puts the phone back" (workouts, name, photos) |
| still works: sign in on a second phone | PARTLY | Real (f) bring-back; Copy, "a second bring-back makes no doubles". Routines and weights not read |
| still works: sign in with another account | PASS | Unit slowJobsStop "erased, then another member signs in": only the own workout goes; copyCounting GUARD |
| still works: duplicate a routine | PARTLY | Round, f420-03b-one-copy (My routines 1 to 2); Real (i). Counting to the limit of 4 not proven here |
| still works: start records fresh | PASS | Unit recordStart "a deleted workout reconciles from the day too"; Round, p9-09-records-since |
| still works: the waiting list | PASS | Unit d46Outbox "one lock..." and "each is sent by its own rule" |
| still works: exercise clips | PARTLY | Round, clip-on-01-summary and clip-off-01-summary show the exercise. The kept files and the switch were not proven |

## Screen finds
| Screen | What | Picture | Bad |
|---|---|---|---|
| Workout page, delete | When only the records step fails, the member hears nothing; the spec promises a word. The records repair themselves later | none (code: useWorkoutActions.ts, onDelete) | small |
| Finish, could not save | Two messages at once say the same: a banner "tap Finish again" and a pop-up "tap Finish to try again" | uf-03-could-not-save | small |
| Coach | The text in the ask box "Ask your coach anything" is cut on its third line; the row of quick buttons above is cut too | rel-r795-b-deleted | middle |
