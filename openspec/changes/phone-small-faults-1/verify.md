# Verify: phone-small-faults-1 (R-1277)

A fresh checker who did not build it, 31 Dec 2026, on commit 15d2e737e (branch build/audit-phone-11). The code of each row and the body of its tests were read. The result lines come from the logs of the runs. The pictures named below were opened.

**Count: 27 scenarios. 26 PASS, 1 NOT PROVEN, 0 failed (rows 16 and 17 graded on 147a61fed, the other 25 on 4e0c0fa03).** No wrong behaviour was found. For the NOT PROVEN row (22) the code reads right, but the scenario itself was not seen to its end. The list at the end says what is missing.

## Last rows graded on 147a61fed
A fresh checker who did not build it, 31 Dec 2026, on commit 147a61fed (branch check/build/audit-phone-11). Only the rows named here were graded: 16 and 17. All other rows keep their grade from 4e0c0fa03. Between 4e0c0fa03 and 147a61fed no source file of the app changed (git diff): only 3 test files and papers, so those grades still hold.
- **OWNER 52911574695** (font scale 1.3, large display) and **NORMAL 52911629820** = part u1300 on 4e0c0fa03, "PASSED on its first try" in both logs. The pictures named in the rows were opened from both phones.

## Graded again on 4e0c0fa03
A fresh checker who did not build it, 31 Dec 2026, on commit 4e0c0fa03 (same branch). Each open row was graded again, and each PASS row whose code or scenario text changed after 15d2e737e. **Rows that were not touched keep their old run numbers.**
- **UNIT 52910572019** = quick check on 4e0c0fa03, green: all unit tests of the member app. Each test file named with this number has a green mark in its log.
- **WEAR 52899861462** = wear-build.yml on 86bc045a4, green, with `:forge-phone:testDebugUnitTest`. GymWidgetTest.kt fills the real widget layout with Robolectric and taps it. No file of the watch app or of forge-phone changed between 86bc045a4 and 4e0c0fa03 (git diff). The log names the test task, not each test.
- The phone round of part u1300 was not ready at that time. It is used above.

## Where the older proof comes from (rows that were not graded again)
- **QUICK** = quick check 52882822229 on 15d2e737e, green: member app 12,528 tests passed, 19 skipped, 0 failed. Each test file named below is in its log with a green mark, except where a row says something else.
- **OWNER** and **NORMAL** = qa-device runs 52883676101 (owner phone, font scale 1.3) and 52883702962 (normal phone) on 15d2e737e, both green. 23 parts passed, 0 failed, in the owner run; the parts used here say "Flow Passed" in both logs.
- **Pictures opened:** all six rel-r1277-01 to -06 from both phones; rel-r551-01, rel-f61-02, rel-r910-n4 and rel-r872-01 from NORMAL.
- **WEAR** = wear-build.yml 52178994975 on 0278b7edd, green. It is the last run that has GymTapTest. `GymTap.kt` and its test did not change since. In `Widgets.kt` only three lines of words changed (R-1303).
- **CI** = whole ci.yml 52677545878 on da0d9cd10, green. Since then no source file of the phone app changed: only the watch app, tests, phone flows and the version in app.json. It is support, not the proof of a row.
- The older phone runs on 67d728536 are not used.
- "Drawn" = the real page or card runs in a test, with made-up answers from the server or the phone. "Source text" = the test only looks for words in the code. That is not taken as proof of a scenario.

Short names: Sees = test/shop/seesAlwaysThere.test.ts. Photo = test/tracker/backupPhotoCard.test.ts. Demo = test/db/demoStaysOutReal.test.ts. Taps = test/tracker/tapsAndWords.test.ts. Name = test/db/gymPlanNameReal.test.ts. WatchPage = test/tracker/watchPage.test.ts. Install = test/tracker/watchInstall.test.ts.

## Every scenario

### The sharing switches can always be reached

| # | Scenario | Built (file, function) | Proof (test name or phone part + run number) | Result |
|---|---|---|---|---|
| 1 | F1 a gym with no leaderboard | gymSeesParts.ts `gymSeesSub`; GymSettings.tsx `JoinedGymRows`; gym-sees.tsx `GymSeesPage` | The row: "What you share with your gym" when the gym says that it has no leaderboard, and its tap opens the page (Sees, "is there for a member of a gym and opens the page (the gym: hidden)"). The page of such a gym with a trainer view: the trainers switch is there and on, the tap puts it off, the stop is kept and handed to the sender (Sees, "a gym that has trainers but no leaderboard: the trainers switch is there, and a tap stops the sharing"). Both drawn (UNIT 52910572019). Limit: the answers of the gym are made up | PASS |
| 2 | F1b offline with the name switch on | gym-sees.tsx `flip`; leaderboardPush.ts `createBoardPusher` | Sees "a member whose name is on can switch it off" (drawn: on, tap, still there and off, change waits). Row with no answer: Sees "keep". Sent later: leaderboardPush.test.ts "keeps trying ... until it is sent" (QUICK). Phone: uatr1277 opens the row and finds the name switch with no internet (OWNER, NORMAL). Limit: on the phone the name was already off, so this tap was only drawn. Looked at again on 4e0c0fa03: the settings switch now takes no tap in the 0.3 seconds after a pop-up closed; else it works at once (tapShield.test.ts, UNIT 52910572019). The phone run is from before that | PASS |
| 3 | F1d offline with trainer sharing on | gym-sees.tsx `flipTrainers`, `stays`, `summaryOnly`; trainerSync.ts `shareWithTrainers` | uatr1277, both phones, no internet: switch on, tap, off and still there, off again at the next opening; the leaderboard line is not there. Pictures 01 to 03: "up to the last 12 months". uatr1277b: still off with internet (picture 06). Sent later: mateShare.test.ts "stop is sent, again on the next start until it lands", the rule that trainer sharing uses too (QUICK). Limit: nobody looked on the gym's side that the copy was gone. Looked at again on 4e0c0fa03: the settings switch now takes no tap in the 0.3 seconds after a pop-up closed; else it works at once (tapShield.test.ts, UNIT 52910572019). The phone run is from before that | PASS |
| 4 | F1f the machines switch with no answer | gym-sees.tsx `machinesShown` | Sees "the leaderboard answered but the machines did not: the machine switch is there" (drawn, sharing on; QUICK). Switching it off: the same row and the same tap in uatr910s, picture rel-r910-n4 (OWNER, NORMAL). Limit: the tap was made while the gym did answer. Looked at again on 4e0c0fa03: the settings switch now takes no tap in the 0.3 seconds after a pop-up closed; else it works at once (tapShield.test.ts, UNIT 52910572019). The phone run is from before that | PASS |
| 5 | still works: a gym with a leaderboard | GymSettings.tsx; gym-sees.tsx | uatr551 (the 12 months line, "Ask about your workout"), uatr910s (all switches on and off), uatr872 (OWNER, NORMAL); pictures rel-r551-01 and rel-r910-n4. Sees "a gym with everything" and the row "board" (QUICK). Looked at again on 4e0c0fa03: the settings switch now takes no tap in the 0.3 seconds after a pop-up closed; else it works at once (tapShield.test.ts, UNIT 52910572019). The phone run is from before that | PASS |

### The photo copy can always be stopped

| # | Scenario | Built (file, function) | Proof (test name or phone part + run number) | Result |
|---|---|---|---|---|
| 6 | F2 a member who has it on | backup.tsx `usePhotoCopyWasOn`; PhotoBackupCard.tsx; photoBackup.ts `togglePhotoBackup`, `setPhotoBackupOn` | uatr1277, both phones: the card is there and on (picture 04), the tap puts it off, the card stays, and the next visit has no card (picture 05). Photo "the card shows; switched off ..." (drawn). Copies deleted: auditPhase5Body.test.ts "turning it off deletes the folder" (pretend files, QUICK). Limit: the phone had no photos ("No photos to back up yet"). Looked at again on 4e0c0fa03: the card has one new sentence ("Once you leave this page, you cannot turn it on again."); the switch, the delete and the card that stays are the same, and Photo is green (UNIT 52910572019). Looked at again on 4e0c0fa03: the settings switch now takes no tap in the 0.3 seconds after a pop-up closed; else it works at once (tapShield.test.ts, UNIT 52910572019). The phone run is from before that. The new sentence was only read in the code: no test looks for it, and picture 04 is from before it. The scenario does not name it | PASS |
| 7 | F2b an iPhone with the setting from a restored file | backup.tsx `usePhotoCopyWasOn`, `onIphone` | Photo "on an iPhone ... there is no card" (the page drawn as on an iPhone, setting on; QUICK). Limit: not seen on an iPhone | PASS |
| 8 | still works: one backup | backup.tsx `BackupPage` | Photo "the photo copy is off: one backup, as before" (exact list of the page, QUICK). uatr1277, picture 05: account, "Download my data", "Restore from a backup", "Bring back a Google Drive backup" (NORMAL) | PASS |

### The demo is never taken for the member's own workouts in a file or a text

| # | Scenario | Built (file, function) | Proof (test name or phone part + run number) | Result |
|---|---|---|---|---|
| 9 | F3 the demo and one own workout | historyExport.ts `exportedSessionIds`; aiSummaryService.ts `getAiSummaryWorkouts`, `firstOwnDay` | Demo, real database with the app's own demo: "the file holds only the own workout" (1 workout, 1 set), "the gym's report ...", "the text for an AI holds only the own workout, and begins on its day" (QUICK) | PASS |
| 10 | F3b only the demo | historyExport.ts `saveMyHistory`; BackupCard.tsx `SaveHistoryCard`; ask-ai.tsx `AskAiPage` | test/db/demoOnlyPages.test.ts, both real pages drawn on the real test database with the app's own demo: "Ask an AI" says "No workouts in the last 4 weeks" and has no share button; "Save my history" says "Nothing to save yet — log a workout first.", and no file is written or shared. With one own workout both work, so the test can tell the two apart (UNIT 52910572019) | PASS |
| 11 | still works: no demo | The same functions | importExportPhase8.test.ts (file not changed by this change): the file is byte for byte the text of all rows, kg and lb, also through the real save. Demo "no demo on the phone": every workout is in the file and in the text. engine/aiSummary.test.ts: the text itself (QUICK). uatf61, picture rel-f61-02 (OWNER, NORMAL) | PASS |

### A tap opens what its words say

| # | Scenario | Built (file, function) | Proof (test name or phone part + run number) | Result |
|---|---|---|---|---|
| 12 | F4 an old reading on the gym widget | GymTap.kt `path`; Widgets.kt `gym` | GymWidgetTest "an_old_reading_names_the_gym_tab_and_opens_it_and_check_in_still_opens_the_camera": the real layout with a reading of 31 minutes says "Not known now" and "The Gym tab in MettleUp shows how busy it is now"; a tap on the widget opens forgeai://shop (the Gym tab), a tap on "Check in" opens forgeai://scan (WEAR 52899861462). Limit: not tapped on a real home screen | PASS |
| 13 | F4b the member left the gym | Widgets.kt `gym` (the two states with no gym) | GymWidgetTest "the_member_left_the_gym_no_old_tap_stays": the same view is filled again after the member left, says "Join your gym", and both taps open the Gym tab; "the_app_was_never_opened_both_taps_open_the_app": "Open", both taps open the Gym tab (WEAR 52899861462). Limit: not tapped on a real home screen | PASS |
| 14 | still works: a fresh reading on the gym widget | GymTap.kt `path`; Widgets.kt `gym` | GymWidgetTest "a_fresh_reading_says_how_busy_it_is_and_both_taps_open_the_camera": a reading of 29 minutes, a tap on the widget and one on "Check in" both open forgeai://scan. Exactly 30 minutes: the rule in GymTapTest (WEAR 52899861462). Limit: not tapped on a real home screen | PASS |
| 15 | F5 the note about the two setup answers | StraightInNoteCard.tsx `open` | straightInNoteCard.test.ts (drawn): the tap goes to "Your profile", the page with both answers, the note is gone and saved as done (QUICK). Limit: not seen on a phone in these runs | PASS |
| 16 | F5b the phone holds MettleUp back | restAlertAccess.ts `restAlertStatus`, `statusText`, the opening of the app's page; RestAlertsStatusRow.tsx | On both phones Android itself was told to restrict the app: the runner sets the system switch RUN_ANY_IN_BACKGROUND to "ignore", which is Android's own background restriction, and the app asks Android (`isBackgroundRestricted`). No answer is made up. Picture rel-r1300-06-held-back: "Rest alerts: May be late — tap to fix. Your phone stops MettleUp in the background. Tap here, open "Battery" and let MettleUp run in the background." The tap opens the phone's "App info" page; picture rel-r1300-07-battery shows it with the line "App battery usage" (OWNER 52911574695, NORMAL 52911629820). The drawn test of the row stays green (drawnSmallTruths.test.ts, UNIT 52910572019). Limits: on this Android the line is named "App battery usage", not "Battery"; the page behind that line was not opened; both phones are emulators | PASS |
| 17 | F5c a routine file | ShareRoutineSheet.tsx | Picture rel-r1300-05-share-sheet from the owner phone (font scale 1.3, large display): the whole line stands in the sheet in three lines, "To open the file, the other member taps “Find a plan” in MettleUp, then “Import a routine file”.", with no "..." and nothing cut at an edge. On the normal phone it stands in two lines, also whole (OWNER 52911574695, NORMAL 52911629820). The line has no limit of lines (drawnSmallTruths.test.ts, UNIT 52910572019). Limit: no text size above 1.3 was looked at; the largest sizes are not tested, by the owner's rule | PASS |

### A trainer's new plan name reaches the phone

For rows 18 to 21 the test runs the app's own sync on a real database. The gym's answer is made up. Read: the server gives a saved plan a new version each time, so a rename arrives as a new version (0024_workout_plans.sql). Limit: no rename was made in a real panel and read on a phone.

| # | Scenario | Built (file, function) | Proof (test name or phone part + run number) | Result |
|---|---|---|---|---|
| 18 | F6 the trainer renames a plan | gymPlanSteps.ts `folderNameFor`; gymPlansSync.ts `syncGymPlans`; routineMerge.ts `saveImportedFolder` (`renameFrom`) | Name "the folder has the new name, and the next one" (QUICK) | PASS |
| 19 | F6b the member's own name | The same | Name "the member's own name stays, also when the trainer renames the plan" (a version with the old name, then one with a new name) and "the member renames the folder while the phone saves ..." (QUICK) | PASS |
| 20 | F6c a folder from before this change | gymPlanSteps.ts `folderNameFor`, `namesToRemember` | Name "it has another name than the plan ...: it stays" (QUICK). A later rename: after that save the folder is in the state that row 19 tests with a second rename | PASS |
| 21 | F6d a folder from before this change, before the rename | gymPlanSteps.ts `namesToRemember`; folderRepo.ts `rememberPlanName` | Name "the same version comes again: the name is remembered, so the next rename arrives", and "a choice made while the name is remembered stays" (QUICK) | PASS |

### A waiting watch update has a place

No watch was connected in any of these runs. What Wear OS says is made up in the tests.

| # | Scenario | Built (file, function) | Proof (test name or phone part + run number) | Result |
|---|---|---|---|---|
| 22 | F7 the update waits | watchInstall.ts `watchRowLine`; settings/index.tsx; settings/watch.tsx `onOlder`; watchUpdate.ts `updateOnWatch` | Proven: Settings says "Older version on your watch" and opens the page (test/tracker/settingsWatchLine.test.ts, drawn); the page has its row, the tap asks for Play Store on that watch and says what to do (WatchPage, drawn); no word promises an update (Install) (UNIT 52910572019). Not proven: Play Store that opens on a real older watch. What Wear OS says is made up. Known limit, accepted on 31 Dec 2026: there is no older watch to test with | NOT PROVEN |
| 23 | F7c two watches | settings/watch.tsx; `watchRowLine` | Settings: "an older watch beside one with no MettleUp" gives "Install on watch" (test/tracker/settingsWatchLine.test.ts, drawn). Its page has both rows, and each tap does its own work (WatchPage "beside a watch that has no MettleUp yet", drawn) (UNIT 52910572019). Limit: no two real watches | PASS |
| 24 | still works: a watch that is up to date | `watchRowLine`; watchUpdate.ts `watchUpdateState` | Settings says "Installed" for the version of the phone, a newer one, one that nobody can read, and no answer (test/tracker/settingsWatchLine.test.ts, drawn). The page says "Installed" with no row about a version, for the same version and for one that Wear OS cannot say (WatchPage, drawn) (UNIT 52910572019). Limit: the answers of Wear OS are made up | PASS |
| 25 | F7b the app does not open on the watch by itself | watchInstall.ts `installNote`; settings/watch.tsx `onInstall` | WatchPage "a tap on "Installed" says what happens at the next workout": with the switch off the tap says "MettleUp is already on your watch. Open it there when you start a workout."; with it on, "it opens on your watch too" (the real page, drawn and tapped; UNIT 52910572019). If the page forgot the switch, the test would go red | PASS |

### Shared routines and new plans follow the member's choices

| # | Scenario | Built (file, function) | Proof (test name or phone part + run number) | Result |
|---|---|---|---|---|
| 26 | F8 a chosen rep range | plansService.ts `sharedRoutinesOf`, `routineFileOf`; routineShare.ts `shareRoutinesAsText` | sharedRanges.test.ts: the setting is chosen, the real share runs, and the text has the range of the rule that the routine's page uses, for three choices; the plank has its own; the file keeps the routine's range. sharedRangeReal.test.ts says the same (real database, QUICK) | PASS |
| 27 | F9 a hidden exercise | plansService.ts `hiddenKeys`; planBuilderStore.ts `withHidden`; plan/build.tsx; plan/make.tsx | In neither plan: makePlanDrawn.test.ts "is not in the plan of Make my plan ...". In no swap: the same file, "is not in the swap list of the plan, where it stood before it was hidden": the list is opened before and after the exercise is hidden, on a real database. Not in the member's own list: phase4Plans.test.ts (UNIT 52910572019). Limit: the sheet of the swap list is a stand-in that writes down the names it gets; read: the real sheet shows those names only | PASS |

## What is still missing (1 row)

| Row | Missing | What closes it |
|---|---|---|
| 22 | Play Store that opens on a watch | Only a real watch with an older version can show it. Accepted as a known limit on 31 Dec 2026 by the managing chat; the change closes with this limit |
