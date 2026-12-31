# Verify: phone-small-faults-1 (R-1277)

A fresh checker who did not build it, 31 Dec 2026, on commit 15d2e737e (branch build/audit-phone-11). The code of each row and the body of its tests were read. The result lines come from the logs of the runs. The pictures named below were opened.

**Count: 27 scenarios. 15 PASS, 12 NOT PROVEN, 0 failed.** No wrong behaviour was found. For each NOT PROVEN row the code reads right, but nobody has seen the scenario itself. The list at the end says what is missing.

## Where the proof comes from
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
| 1 | F1 a gym with no leaderboard | gymSeesParts.ts `gymSeesSub`; GymSettings.tsx `JoinedGymRows`; gym-sees.tsx `GymSeesPage` | Proven: the row with "What you share with your gym" when the gym says it has no leaderboard, and its tap (Sees, "is there for a member of a gym ... hidden", drawn, QUICK). Not proven: the trainers switch on the page of such a gym. The "hidden" page test has no trainer view and never looks for that switch. The tests that show and tap it use "no answer" or a gym with a leaderboard. Read: the switch does not depend on the leaderboard | NOT PROVEN |
| 2 | F1b offline with the name switch on | gym-sees.tsx `flip`; leaderboardPush.ts `createBoardPusher` | Sees "a member whose name is on can switch it off" (drawn: on, tap, still there and off, change waits). Row with no answer: Sees "keep". Sent later: leaderboardPush.test.ts "keeps trying ... until it is sent" (QUICK). Phone: uatr1277 opens the row and finds the name switch with no internet (OWNER, NORMAL). Limit: on the phone the name was already off, so this tap was only drawn | PASS |
| 3 | F1d offline with trainer sharing on | gym-sees.tsx `flipTrainers`, `stays`, `summaryOnly`; trainerSync.ts `shareWithTrainers` | uatr1277, both phones, no internet: switch on, tap, off and still there, off again at the next opening; the leaderboard line is not there. Pictures 01 to 03: "up to the last 12 months". uatr1277b: still off with internet (picture 06). Sent later: mateShare.test.ts "stop is sent, again on the next start until it lands", the rule that trainer sharing uses too (QUICK). Limit: nobody looked on the gym's side that the copy was gone | PASS |
| 4 | F1f the machines switch with no answer | gym-sees.tsx `machinesShown` | Sees "the leaderboard answered but the machines did not: the machine switch is there" (drawn, sharing on; QUICK). Switching it off: the same row and the same tap in uatr910s, picture rel-r910-n4 (OWNER, NORMAL). Limit: the tap was made while the gym did answer | PASS |
| 5 | still works: a gym with a leaderboard | GymSettings.tsx; gym-sees.tsx | uatr551 (the 12 months line, "Ask about your workout"), uatr910s (all switches on and off), uatr872 (OWNER, NORMAL); pictures rel-r551-01 and rel-r910-n4. Sees "a gym with everything" and the row "board" (QUICK) | PASS |

### The photo copy can always be stopped

| # | Scenario | Built (file, function) | Proof (test name or phone part + run number) | Result |
|---|---|---|---|---|
| 6 | F2 a member who has it on | backup.tsx `usePhotoCopyWasOn`; PhotoBackupCard.tsx; photoBackup.ts `togglePhotoBackup`, `setPhotoBackupOn` | uatr1277, both phones: the card is there and on (picture 04), the tap puts it off, the card stays, and the next visit has no card (picture 05). Photo "the card shows; switched off ..." (drawn). Copies deleted: auditPhase5Body.test.ts "turning it off deletes the folder" (pretend files, QUICK). Limit: the phone had no photos ("No photos to back up yet") | PASS |
| 7 | F2b an iPhone with the setting from a restored file | backup.tsx `usePhotoCopyWasOn`, `onIphone` | Photo "on an iPhone ... there is no card" (the page drawn as on an iPhone, setting on; QUICK). Limit: not seen on an iPhone | PASS |
| 8 | still works: one backup | backup.tsx `BackupPage` | Photo "the photo copy is off: one backup, as before" (exact list of the page, QUICK). uatr1277, picture 05: account, "Download my data", "Restore from a backup", "Bring back a Google Drive backup" (NORMAL) | PASS |

### The demo is never taken for the member's own workouts in a file or a text

| # | Scenario | Built (file, function) | Proof (test name or phone part + run number) | Result |
|---|---|---|---|---|
| 9 | F3 the demo and one own workout | historyExport.ts `exportedSessionIds`; aiSummaryService.ts `getAiSummaryWorkouts`, `firstOwnDay` | Demo, real database with the app's own demo: "the file holds only the own workout" (1 workout, 1 set), "the gym's report ...", "the text for an AI holds only the own workout, and begins on its day" (QUICK) | PASS |
| 10 | F3b only the demo | historyExport.ts `saveMyHistory`; BackupCard.tsx `SaveHistoryCard`; ask-ai.tsx `AskAiPage` | Proven: with only the demo nothing is written (Demo "no own workout: no file", QUICK). Not proven: what the two pages say. No test draws them with only the demo, and no phone part opens them so. The text for an AI with only the demo has no test. Read: "Nothing to save yet — log a workout first." and "No workouts in the last 4 weeks" | NOT PROVEN |
| 11 | still works: no demo | The same functions | importExportPhase8.test.ts (file not changed by this change): the file is byte for byte the text of all rows, kg and lb, also through the real save. Demo "no demo on the phone": every workout is in the file and in the text. engine/aiSummary.test.ts: the text itself (QUICK). uatf61, picture rel-f61-02 (OWNER, NORMAL) | PASS |

### A tap opens what its words say

| # | Scenario | Built (file, function) | Proof (test name or phone part + run number) | Result |
|---|---|---|---|---|
| 12 | F4 an old reading on the gym widget | GymTap.kt `path`; Widgets.kt `gym` | Proven: the rule, "an old reading opens the gym tab" (GymTapTest, WEAR). Not proven: the widget itself. Its two taps are only checked as source text (Taps, QUICK). It was never drawn or tapped. Note: R-1303 changed the words: the widget now says "The Gym tab in MettleUp shows how busy it is now" | NOT PROVEN |
| 13 | F4b the member left the gym | Widgets.kt `gym` (the two states with no gym) | Source text only (Taps "with no gym ...", QUICK). That no old tap stays on "Join your gym" after the member left was never shown | NOT PROVEN |
| 14 | still works: a fresh reading on the gym widget | GymTap.kt `path`; Widgets.kt `gym` | Proven: the rule, also at exactly 30 minutes (GymTapTest, WEAR). Not proven: a tap on the widget that opens the camera | NOT PROVEN |
| 15 | F5 the note about the two setup answers | StraightInNoteCard.tsx `open` | straightInNoteCard.test.ts (drawn): the tap goes to "Your profile", the page with both answers, the note is gone and saved as done (QUICK). Limit: not seen on a phone in these runs | PASS |
| 16 | F5b the phone holds MettleUp back | restAlertAccess.ts `restAlertStatus`, `statusText`, the opening of the app's page; RestAlertsStatusRow.tsx | Proven: a restricted app gives this state (phase2RestTimer.test.ts), and the state gives these words (Taps, QUICK). Not proven: the row on a phone that Android restricts, and that the page that opens has "Battery" | NOT PROVEN |
| 17 | F5c a routine file | ShareRoutineSheet.tsx | Source text only (Taps: the sentence is in the file, and both names are on "Find a plan"; QUICK). The sheet was never drawn, and no picture shows that the longer line fits | NOT PROVEN |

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
| 22 | F7 the update waits | watchInstall.ts `watchRowLine`; settings/index.tsx; settings/watch.tsx `onOlder`; watchUpdate.ts `updateOnWatch` | Proven: the page has its row, the tap asks for Play Store on that watch and says what to do (WatchPage, drawn); no word promises an update (Install; QUICK). Not proven: the line in Settings (the rule and source text only), and Play Store that opens on a watch | NOT PROVEN |
| 23 | F7c two watches | settings/watch.tsx; `watchRowLine` | Proven: the page has both rows, and each tap does its own work (WatchPage "beside a watch that has no MettleUp yet", drawn, QUICK). Not proven: the line in Settings (rule only), and two real watches | NOT PROVEN |
| 24 | still works: a watch that is up to date | `watchRowLine`; watchUpdate.ts `watchUpdateState` | Proven: the page says "Installed" and has no row about a version when the versions are the same (WatchPage, drawn, QUICK). Not proven: the line in Settings, and the page when Wear OS cannot say the version (rules only) | NOT PROVEN |
| 25 | F7b the app does not open on the watch by itself | watchInstall.ts `installNote`; settings/watch.tsx `onInstall` | Proven: the words for "off" (Install, QUICK). Not proven: that the tap uses them. The drawn test always has the switch on and never taps "Installed". If the page forgot the switch, all tests would stay green. Read: the page hands it over | NOT PROVEN |

### Shared routines and new plans follow the member's choices

| # | Scenario | Built (file, function) | Proof (test name or phone part + run number) | Result |
|---|---|---|---|---|
| 26 | F8 a chosen rep range | plansService.ts `sharedRoutinesOf`, `routineFileOf`; routineShare.ts `shareRoutinesAsText` | sharedRanges.test.ts: the setting is chosen, the real share runs, and the text has the range of the rule that the routine's page uses, for three choices; the plank has its own; the file keeps the routine's range. sharedRangeReal.test.ts says the same (real database, QUICK) | PASS |
| 27 | F9 a hidden exercise | plansService.ts `hiddenKeys`; planBuilderStore.ts `withHidden`; plan/build.tsx; plan/make.tsx | Proven: the exercise is in neither plan, hidden with the app's own function on a real database (makePlanDrawn.test.ts "is not in the plan of Make my plan ...", drawn), and it is not in the member's own list (phase4Plans.test.ts; QUICK). Not proven: the swap. That the swap list leaves it out is only source text; no test opens the list | NOT PROVEN |

## What is missing, and the cheapest way to get it

| Rows | Missing | Cheapest proof |
|---|---|---|
| 1 | The trainers switch at a gym that says it has no leaderboard | One more case in seesAlwaysThere.test.ts: board "hidden", a trainer view, sharing on; see the switch and tap it |
| 10 | The words of both pages with only the demo | One drawn test of the two pages on the real test database with the demo |
| 25 | The tap on "Installed" with the switch off | One more case in watchPage.test.ts with the switch off |
| 27 | The swap list with a hidden exercise | A few lines in makePlanDrawn.test.ts: open the swap list, the hidden exercise is not in it |
| 17 | The share sheet of a routine | One picture in a phone part that has a routine |
| 16 | The row on a restricted phone, and the page behind it | One short phone part: restrict the app with adb (run-conditions.sh, C6b, does it already), picture of the row, tap, "Battery" is on the page |
| 12, 13, 14 | The widget and its taps | One Robolectric test of `Widgets.gym` in wear-build.yml (the module has Robolectric): draw the four states, tap the widget and the words, read the link. Or a phone part that puts the widget on the home screen, as uat-k1.yaml does with another widget |
| 22, 23, 24 | The line in Settings, and Play Store on a watch | Settings: one drawn test with made-up versions. Play Store on a watch: only a real watch with an older version can show it |
