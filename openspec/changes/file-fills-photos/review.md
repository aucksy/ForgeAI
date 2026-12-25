# Review of the plan (24 Dec 2026)

A fresh critic read the plan `photos-come-back` and the code. This part was D6 of that plan. The critic did not read this folder; it was cut out afterwards. "Checked" is what the planner read in the code.

| # | Find | Checked | Answer |
|---|---|---|---|
| A1 | "Missing" is also the answer to a read error; the restore writes over the file of the same id, and a failure removes the new one too | True: `fileSize` catches every error, `openWrite` deletes first, `restoreWithProfile` removes `dest` and all placed files | `isGone` (D1), a new name for each file (D3), old files last (D5) |
| A1, second part | Point the row at the new file after the database commit | Works, but leaves a moment between the two | The row turns inside the same transaction (D4) |
| A1, third part | The picture is there under the right name: only the row changes | True after a move of the folder | D2 uses the step of R-1152 |
| A2 | A small copy blocks the full-size photo | True | Progress and workout photos: a larger entry comes in (D2). Not for an exercise or the profile: there the size does not prove that it is the same picture |
| A5 | Undo puts dead addresses back; "Add" never matches a dead address | True: `AND media_uri IS NULL`, and both undo ways restore the rows from the copy | D4 and D6 |
| Tests | Failed write and refused transaction over a file; read error; small against full; dead address in "Add"; undo for exercise and profile; restore beside the bring-back | None of them exists today | Tasks 1.1 and 1.2 |

## Round 2 (24 Dec 2026)

A fresh critic read this folder. The planner looked at each point in the code.

| # | Find | Checked | Answer |
|---|---|---|---|
| A1 | A folder that cannot be read looks empty on Android; a good picture is then deleted | True: `JavaFile.kt`, `listFiles() ?: emptyList()` | D1: the older listing, which throws, AND `exists: false`. D5: "Add" never deletes for an exercise or the profile; a workout or progress photo goes only when its size was read and is smaller |
| A2 | An error after COMMIT removes the photos of a restore that is in | True. Also: a new phone loses its profile, and the member reads "Nothing was changed" | D6: a mark inside the transaction tells if the data is in; else only files that no row names go; rows not readable: all stay |
| A3 | The bring-back writes a small copy over the full photo on a read error; the exercise row is cleared | True in all three places | D11, all with D1 |
| A4 | A killed restore leaves photos behind | True: nothing sweeps these folders | D8, D10 |
| B1 | `putBackRefilled` compares addresses of two days; no media type; no look at the file | True | D7 |
| B2 | A second try of a Google Drive restore overwrites `added` | True: `{ ...kept, added: … }` | D12 joins them; settings are those of the first try |
| B3 | Both profile updates write without a look at the address | True for "Add" and the bring-back. For "Replace" a condition is wrong: the bring-back can change the address meanwhile, and the full photo would then stay out | D4: "Add" with the condition; "Replace" reads the row inside its transaction. D11: the bring-back with the condition |
| B4 | The bring-back does not read the row again when its address is the same | True | D11: always |
| B5 | Files and photos are one count; photos of a workout under another id go without a word | True | D13, with the sentence that was decided |
| B6 | One listing for each photo | True for the first plan | D1, D2: one call, each folder one time |
| C1 | The promise for the profile photo was not true: the small copy is back before the member opens the file | True | D15: owner summary, spec and phone test say it; the test leaves `profile-backup/` alone |
| C2 | The profile's small copy is old after a restore | True | D14 |
| C3 | A file of another person could fill the profile photo | True | D2 |
| C4 | Two entries with one id | True: the reader does not filter them | D2: the first counts |
| C5 | "Replace" leaves the old exercise picture or video | True. But right after the commit is too early: "Undo restore" and the Google Drive undo (24 hours) put back rows that name it, so the exercise would show an empty square | D9: they go at a later start, when no row and no undo names them |
| C6 | Tests | `driveBackup.test.ts` has two file stores, so a dead address cannot show there | Tasks 1.1 to 1.4 |

## Code review, 25 December 2026

A fresh reviewer read the finished code. A = a photo can be lost, B = wrong result, C = small.

| # | Find | Answer |
|---|---|---|
| 1 (A) | A second restore, or a second start-up in the same process (Android makes the screen again after a change of font size, density or language), deletes the photos that a running restore writes; the Settings page does not hold Back | Repaired. One restore at a time in the process: the second is refused before it looks at anything, also a Google Drive restore and its undo ("Your backup is still being restored. Wait a minute, then try again."). The sweeps leave the names that this process writes. The start-up looks at photos once in a process: a second start-up beside an undo could take the old pictures that the undo names a moment later. The page holds Back while a restore or its undo runs |
| 2 (A) | "Undo the last restore" brings workouts back without their photos after a restart: the start-up removed the photos of the workouts that the restore took away | Repaired. While the undo is offered (or cannot be told) the photos without a workout stay, rows and files; after the 24 hours the start-up removes them as before |
| 3 (B) | A Google Drive restore that stops after its data is in leaves an undo copy that does not know what was added | Repaired. The restore's own transaction keeps what it added (rows, files, filled rows, the settings of before) under the id that the undo copy has; the undo, and a second try, read it when the copy was not told |
| 4 (B) | "Nothing was changed" can be untrue: an error after the data is in | Repaired. After the data is in, an error of the records is logged, their note stays (they are worked out later) and the member sees the normal result; so does an error while the screens refresh. Only an erase still ends it with an error. Left: when the database gives an error and cannot be read after it, nobody can tell, and the old words show |
| 5 (B) | "Add" puts another person's face on a member who has no profile photo | Repaired. In "Add" the profile photo comes in only from a file that shares a workout or a photo with this phone, also when there is none. "Replace" and an empty phone as before. Price: a member whose history came from another import adds the photo by hand |
| 6 (B) | Two small-copy jobs can overlap and keep the wrong face | Repaired, with a line of its own in `profilePhoto.ts`, not `exclusive`: a pick and a removal wait for that line, and `exclusive` may be shrinking a hundred progress photos. All jobs go through it (pick, removal, start-up, restore) and read the row when their turn comes. An erase during a job: no copy stays |
| 7 (C) | A small picture whose row turned stays for ever when the app closes right after the data is in | Repaired. The names go into `restore_old_files` in the transaction, in both ways of restoring; not those whose file was gone |
| 8 (C) | The names of all new photos leave the list, also of one that could not be removed | Repaired. Only the names that a row has now leave the list; the next start or restore removes the rest |
| 9 (C) | Photos that will stay out ("Add", their workout is here from another import) need room and are unpacked first | Repaired. "Add" leaves them out before the room is counted; the count in the result is the same. A photo whose workout is in no place at all is left out too |
