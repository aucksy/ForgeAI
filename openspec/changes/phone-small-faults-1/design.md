# Design: phone-small-faults-1

Paths are under apps/mobile. Read at 8501592cf (0.88.0). No file here is changed by an open branch of Mobile Apps (compared 28 Dec 2026, 00:32: welcome-back, pause-told, share-gym, clips-app, the smooth pages).

## 1. The causes, in the code
1. `components/settings/GymSettings.tsx` JoinedGymRows shows the row only while `boardLive`. `app/settings/gym-sees.tsx` puts the name, mates and machines switches under `live` too. The trainer switch stands outside, but no row opens the page.
2. `components/settings/PhotoBackupCard.tsx` stands only on `/settings/phone-backup`, which no row opens. `photoBackupAtStart` goes on.
3. `services/historyExport.ts` exportedSessionIds and `services/aiSummaryService.ts` read every workout.
4. `Widgets.kt`: one tap target for all readings, "scan". `StraightInNoteCard.tsx`: '/profile'. `restAlertAccess.ts`: "Allow it".
5. `services/gymPlansSync.ts` saves `before.name`, always.
6. `services/watchUpdateCard.ts` keeps "Later"; no settings page reads `readWatchUpdate`.
7. `services/plansService.ts` sharedRoutinesOf sends the stored range; the routine page shows `rangeForRow`. `store/planBuilderStore.ts` build knows only the member's typed list.

## 2. The change
1. **Sharing.** New pure file `src/shop/gymSeesParts.ts`: `gymSeesSub(boardLive, showName)` and `gymSeesParts(input)`. Input: `board` 'waiting' | 'live' | 'hidden' | 'none', `matesLive`, `nameOn`, `sharing`, `trainersOn`, `machinesOn` (each: on now, or on when the page opened), `machines` (the gym's answer: true, false, or null for no answer), `trainer` (the gym has the trainer view), `machinesAsked` (the machines question has ended), `ended` (the trainer and machines questions have ended). Output `{ card, name, mates, machines, trainers, notLive, nothing, asking }`: mates = (live and matesLive) or sharing. name = live, nameOn or mates. machines = the gym said yes, or machinesAsked with no answer and machinesOn, whatever board says. trainers = trainer or trainersOn. notLive = board 'hidden'. any = one of the four switches. nothing = not any, not notLive, ended, and board is not 'waiting'. asking = not any, not notLive, not nothing. card = name, mates or machines. `ensureBoardRead` returns 'live' | 'hidden' | 'none' (before: nothing); new hook `useBoardState(link)` in useBoardLive.ts gives the board state. The trainers card shows its help and ask buttons only when the gym answered, as today. JoinedGymRows shows the row always; the page draws the parts. New words in BOARD_WORDS: `seesRowSubShare` "What you share with your gym"; `asking` "Asking your gym…"; `nothingToSwitch` "There is nothing to switch on or off here right now. If your phone is offline, open this page again when you are online."
2. **Photo copy.** `app/settings/backup.tsx` reads `isPhotoBackupOn()` on focus and shows PhotoBackupCard under the file rows when it was on at one look since the page opened, so the card stays after the tap until the page is left. Android only (`onIphone()`): the card's words are about Android's backup; on an iPhone the copy stays in the app's own folder, beside the photos. A failed read counts as off, as today in the service.
3. **Demo.** exportedSessionIds and the two reads of aiSummaryService drop `demoSessionIds()`. A failed read of the demo mark stops the export with today's error words: better no file than a wrong one.
4. **Widget.** New pure file `GymTap.kt`: `path(word, at, now, freshMs)` = "scan" for a fresh reading, else "shop". The whole widget uses it (code 23). The words "Check in" get their own tap, always "scan" (code 25; 21 to 24 are taken); in the two states with no gym the same words get "shop", so a reused view keeps no old tap. `res/layout/forge_widget_gym.xml`: the space around those words (8dp above, 16dp below) moves from the row and the root into the words, and 24dp comes before them, so the target grows to about 41dp and nothing moves. The spoken text of an old reading, and of "Not known yet", ends with "Tap to open the Gym tab".
5. **Taps and words.** StraightInNoteCard opens '/edit-profile'. held-back: 'Your phone stops MettleUp in the background. Tap here, open "Battery" and let MettleUp run in the background.' (the words for the switch differ between Android versions and makers). ShareRoutineSheet: 'Send text that anyone can read, or a file for another MettleUp member. They open the file in MettleUp with "Find a plan", then "Import a routine file".'
6. **Plan name.** `FromGym.planName?: string` (the name that the gym sent; at most 80 characters, as gymPlans.ts reads it; `parseFolderSettings` in folderRepo.ts reads it). New pure `folderNameFor(before, plan)` in `lib/gymPlanSteps.ts`: the plan's name when `before.name === before.settings.fromGym.planName`, else `before.name`. saveImportedFolder gets `opts.renameFrom`: in its transaction, `UPDATE workout_plans SET name = ? WHERE id = ? AND name = ?`, so a rename by the member during the sync wins. The field is optional: an older app ignores it. New pure `namesToRemember(gymId, plans, folders)`: the folders of this gym with the plan's version, no planName, and the plan's name; gymPlansSync gives each its planName with `rememberPlanName(folderId, name)` in folderRepo.ts (one transaction: it reads the settings again, so a choice made meanwhile stays).
7. **Watch update.** `watchRowLine(state, older = false)`: "Older version on your watch" when installed and older ('update-ready' of `readWatchUpdate`). `app/settings/index.tsx` (the line, 233) reads it on focus beside `readWatchState`. `app/settings/watch.tsx` adds the row "Your watch has an older version of MettleUp" with "Tap to look for the update on your watch"; the tap calls `updateOnWatch(targetNode(stale))` and says `stepWords(stepAfter(result))` of today. The mark "tapped" of the pop-up is not written. WATCH_WORDS: `older`, `olderTitle`, `olderTap`, `alreadyByHand` "MettleUp is already on your watch. Open it there when you start a workout." when `watchOpen` is off; `installNote(r, watchOpen = true)` and the tap on "Installed" both use it.
8. **Rep range.** sharedRoutinesOf uses `rangeForRow(pe, pe.exercise, useTrackerPrefs repRange)`, except for logType 'time', as the routine page does.
9. **Hidden.** `hiddenKeys` is exported. The builder's store gets `hidden: string[]` (start; `app/plan/build.tsx` reads `hiddenKeys()` beside the profile). build, swap and the swap list use avoid + hidden; `input.avoid`, its chips and the saved answers stay the member's own.

## Who sees what
| Who | What they see | What they can do |
|---|---|---|
| Member of a gym with no leaderboard | The row, and the trainers switch when the gym has the trainer view | Switch sharing off |
| Member offline | The row; each switch that is on, also after the tap | Switch it off; the gym hears it later |
| Member who waits for the gym's answer | "Asking your gym…" | Wait, or go back |
| Member with no gym | "Join your gym", as today | The same as today |
| Member with the photo copy on | The card on "Backup and restore" | Stop the copy |
| Member with the demo | Only own workouts in the file and the text | The same as today |
| Member with a Wear OS watch | "Older version on your watch" while the watch is behind the phone | Look for the update on the watch |
| iPhone member | Sharing, demo, plan name, rep range, hidden exercises | The same as on Android |

## Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member switches trainer sharing off | The gym's trainers | No summary of this member | The call of today (`shareWithTrainers('setting')`) | At once; offline: at the next start |
| Trainer renames a plan | The member | The folder with the new name | The pop-up of today about a changed plan | At the next sync, at most 10 minutes in the app |
| Member shares a routine | The other member | The ranges that the sender sees | The file or the text | At once |

## Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| The page and the row "What my gym can see" | The phone parts uatr551, uatr872 and uatr910; the help article | still works: a gym with a leaderboard (the phone parts uatr551, uatr872 and uatr910; the help article) | gymSeesParts.test.ts, those three parts |
| `exportedSessionIds` | The gym's monthly report (gymReportMake.ts), "Save my history" | still works: no demo (the gym's monthly report, "Save my history") | importExportPhase8.test.ts and gymReport.test.ts unchanged |
| `aiSummaryService` | "Ask an AI" only | still works: no demo ("Ask an AI" only) | demoStaysOutReal.test.ts |
| The gym widget | The week widget and the Today widget in the same file | still works: a fresh reading on the gym widget (the week widget and the Today widget in the same file do not change) | GymTapTest, r320Widgets.test.ts |
| `saveImportedFolder` | Hevy links, routine files, "Workouts of the day" | F6b (Hevy links, routine files, "Workouts of the day"): without `renameFrom` nothing changes; still works: no demo has no part in it | r1136GymPlansReal.test.ts, auditC3RoutinesReal.test.ts |
| `sharedRoutinesOf` | The text and the file of a routine | F8; still works: no demo has no part in it (the text and the file of a routine). Accepted: a member with a chosen range who shares the same routine again sends other numbers than before, so the receiver can get a second folder, once | sharedRangeReal.test.ts, phase4Plans.test.ts |
| "Backup and restore" | The account card, the file rows, the Drive link | still works: one backup (the account card, the file rows, the Drive link) | backupPhotoCard.test.ts |
| `watchRowLine` | Settings, "Your watch" | still works: a watch that is up to date (Settings, "Your watch") | watchInstall.test.ts |

## Test cases
Each new test is red on 8501592cf, or it is named here as a guard that is green before and after.

| # | File | Red before because |
|---|---|---|
| T1 | test/shop/gymSeesParts.test.ts: F1, F1b, F1c, F1d, F1e, still works; test/shop/gymSeesPage.test.ts draws the page: F1b, F1d | the file does not exist (stub commit: the old rule) |
| T2 | test/tracker/backupPhotoCard.test.ts draws the page: F2, F2b, one backup | the page has no card |
| T3 | test/db/demoStaysOutReal.test.ts (real database): F3, F3b, no demo | the demo is in both |
| T4 | GymTapTest.kt (wear-build.yml, with GymTap.kt in its path list), test/tracker/tapsAndWords.test.ts and one line of r320Widgets.test.ts: F4, F4b, fresh | the tap is always "scan" |
| T5 | test/tracker/tapsAndWords.test.ts: F5, F5b, F5c | old target and words |
| T6 | test/db/gymPlanNameReal.test.ts, and r1136GymPlansReal.test.ts: F6, F6b, F6c, F6d | the old name stays |
| T7 | test/tracker/watchInstall.test.ts and watchPage.test.ts (the page is drawn): F7, F7b, F7c, up to date, and that Settings reads it | no such line |
| T8 | test/db/sharedRangeReal.test.ts: F8, timed | the stored range goes out |
| T9 | test/tracker/phase4Plans.test.ts: F9 | the plan has the hidden exercise |
