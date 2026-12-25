# Review of the plan (24 Dec 2026)

A fresh critic read the plan and the code. Nothing was run. The main chat took all the finds. "Checked" is what the planner read in the code.

| # | Find | Checked | Answer in the plan |
|---|---|---|---|
| A1, A2, A5 | The member's own file can destroy a picture, keeps a small copy, and undo puts dead addresses back | True | Card R-1153, with its own review.md |
| A3 | On a full phone after a reinstall, the only picture left can be deleted (exercise address cleared, switch off, under 18, tap on "Not here") | True: the plan copied and needed space; three places deleted the folder | The copy is moved, not copied (D4). `dropCopies` moves first (D2). An address or a square with a copy that waits is not touched (D4, D5) |
| A4 | Photos can push the workouts out of Android's 25 MB | True: `syncNow` copies first and deletes at the end, and only runs after a photo change or a start | Delete first, and `fitPhotoBackup()` after five events (D3) |
| B1 | An unknown age counted as an adult; a shared family Google account | True: `backupAllowedForAge` lets it through | Unknown age is off; the owner question names both |
| B2 | Nothing ran when the age was saved | True | `photoCopiesAfterAge()` with `ageNow` (D2) |
| B3 | An erase beside the bring-back | True: `relinkNow` has no erase mark | Erase mark, and `photo-backup/` goes first (D4) |
| B4 | "Not here" could be old | True | Again after each bring-back; the tap and the yes look again (D5) |
| B5 | Undo of a Drive restore clears photos after a move | True | Card R-1152 |
| B6 | Two more pages say "stay on your phone" | True: 4 places in `measures/index.tsx` and `measures/add.tsx` | W10b, W10c, task 4.3b with a search |
| B7 | The words promised too much | True: the app cannot know if the phone's backup is on | W3, W4, W5, W9, W12, W14 |
| B8 | Files that no row names stay on an iPhone | True | Later part D7b, task 7.8 |
| B9 | Tasks too big | True | 2.3 and 2.4 are now six tasks; 4.3 is two |
| C1 | An open workout keeps the old address | True | Card R-1152 |
| C2 | The new exercise form refreshes before the save | True: the pick is kept in the form, the row changes in `onSave` | Task 2.4c |
| C3 | Compare names, not addresses | True: an iPhone also writes `/private/var/` | D4, D5, task 2.4e |

One point where two finds pull apart: "the 22 MB limit always wins" and "never delete the only picture". The move answers both, because it empties the folder without free space. Only when the move itself fails does the only picture stay in the folder, and then every other copy goes first.
