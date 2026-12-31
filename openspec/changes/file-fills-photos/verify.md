# Verify: file-fills-photos

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker, 29 Dec 2026 00:22, built nothing

Code judged: b531552d5. "suite" = run 52273798018, job mobile, green. "fills" = apps/mobile/test/backup/r1153FileFillsRows.test.ts (59 of 59), "drive" = apps/mobile/test/backup/driveBackup.test.ts (9 of 9), "back" = apps/mobile/test/tracker/bringBackKeeps.test.ts (12 of 12); all read. Real SQLite, the phone's files are in memory.
**No phone run shows this change.** The Android flow uat-r1153-file and the iPhone flow ios-r1153-file of tasks 3.2 and 3.3 do not exist in qa/. So every PASS below is a unit test, not a real phone.

| Scenario | Grade | Proof |
|---|---|---|
| File after a Google restore | PASS | suite, fills "File after a Google restore; Profile photo whose small copy came back" |
| Profile photo whose small copy came back | PASS | same test, both modes |
| Profile photo that is gone | PASS | suite, fills "Profile photo that is gone" |
| File of another person | PASS | suite, fills "File of another person" |
| File of another person, and no profile photo here | PASS | suite, fills "File of another person, and the member has no profile photo" and "still works: restore on an empty phone" |
| Only a small copy is here | PASS | suite, fills "Only a small copy is here" |
| Picture that is here | PASS | suite, fills "Picture that is here; still works: undo a restore" |
| Picture that cannot be read | PASS | suite, fills "Picture that cannot be read"; back, group "Picture that cannot be read (R-1153)"; filesGone.test.ts "the folder and its parent cannot be read: not gone" |
| Another picture of an exercise | PASS | suite, fills "Another picture of an exercise" |
| Picture under another address | PASS | suite, fills "Picture under another address" |
| The same photo two times in the file | PASS | suite, fills "The same photo two times in the file" |
| Workout that is here from another import | PASS | suite, fills "Workout that is here from another import" (exact words) and "the photos of a workout that is here from another import need no room, and are not unpacked" |
| Number of photos in the result | PASS | suite, fills "Number of photos in the result" |
| No room for the photos | PARTLY | suite, fills "No room for the photos": nothing changes and the needed amount is right. Not shown: the sentence itself; no test or picture holds it |
| Small copies after a restore | PARTLY | suite, fills, group "Small copies after a restore": the copies follow. That a real restore and a real undo call this step, and do not wait, is only checked by looking for the words in the source file |
| still works: restore on an empty phone | PASS | suite, fills "still works: restore on an empty phone"; run 52311252438, pictures bk-02-summary and bk-06-saved ("3 workouts and 1 photo" before and after) |
| still works: Download my data | PASS | suite, fills "still works: Download my data" |
| Damaged photo in the file | PASS | suite, fills "Damaged photo in the file" |
| Database refuses the restore | PASS | suite, fills "Database refuses the restore" |
| Error after the data is in | PASS | suite, fills "Error after the data is in" and "Error after the data is in, while the records are worked out: it is a restore, and the note to do them stays" |
| Error, and the rows cannot be read | PASS | suite, fills "Error, and the rows cannot be read" |
| Restore that was killed | PASS | suite, fills "Restore that was killed: the next start removes the new photos, and no other file" and "... the next restore removes them too" |
| A second restore while one runs | PASS | suite, fills "a second restore while one runs is refused, and the photos of the first stay" (exact words) |
| Second start-up while a restore runs | PASS | suite, fills "a second start-up in the same process leaves the photos that a restore writes" and "a second start-up in the same process takes nothing that "Undo restore" on the page needs" |
| Leaving the page during a restore | PARTLY | suite, fills "the page holds Back while a restore or its undo runs" only looks for a line in the source file. No test or picture taps Back during a restore |
| Erased while photos come in | PASS | suite, fills "Erased while photos come in" |
| Restore beside the start-up bring-back | PASS | suite, back, group "Restore beside the start-up bring-back (R-1153)", 4 cases, both orders |
| Profile photo changes during the bring-back | PASS | suite, back "the new photo stays, and the small copy that came too late is removed" |
| Old pictures after "Replace" | PASS | suite, drive "Old pictures after "Replace"" |
| still works: progress photos after a reinstall | PASS | run 52311252438, pictures 187 and 188; suite, back "a progress photo that is gone" |
| still works: profile photo after a reinstall | PASS | suite, back "the profile photo that is gone" |
| still works: app start | PARTLY | suite, fills "Restore that was killed: the next start ..." (nothing left: no file is looked at) and "a list that is damaged stops nothing". Not shown: the whole app opens when the removal itself gives an error |
| Undo restore | PASS | suite, fills "Undo restore", both modes |
| Undo after "Replace" | PASS | suite, fills "Undo after "Replace"" |
| Undo the last restore, a day later | PASS | suite, drive "Undo the last restore, a day later" |
| Undo after a restart brings the photos of a removed workout | PASS | suite, drive "a workout that the restore took away comes back with its photo, also after a restart" and "after the 24 hours the photo of that workout goes, row and file" |
| Undo when the app closed right after the data was in | PASS | suite, drive "the app closed right after the data was in: the undo knows what was added" |
| Undo after a second try | PASS | suite, drive "Undo after a second try" |
| still works: undo a restore | PASS | suite, fills "Picture that is here; still works: undo a restore" |
| still works: old Google Drive backup | PASS | suite, drive "still works: old Google Drive backup" |

## Screen finds
None in the pictures of the restore and backup pages (bk-02, bk-04, bk-06, rel-112). The changed result line and the "short of space" line are in no picture.
