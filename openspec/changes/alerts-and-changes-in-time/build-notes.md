# Notes of the build (no open question here)

- Review of part 1, the kept line: `keptIn` holds routine ids, not names (this replaces the answer to 1.6 above and D6's text on names); `keptLine(keptIn, routines)` makes the names.
- Review of part 1, the Diet plan page: src/shop/dietRound.ts is one look at the gym; `syncGymDiets` says `failed` when the ask had no answer, also when the Gym tab asked just before.
- Review of part 1, `overtaken` in gymBodySync.ts: compares with the newest GOOD read, not the newest that started.
- Review of part 1, the phone flows: "Delete folder" has no test id (TrackerSheet.tsx gives a row with no value to the shared Sheet.tsx), so it is tapped by its words; the iPhone flow waits for iOS's late question (TF-191).
- Done and committed: 1.1 to 1.8, 2.1, 2.2, and the phone flows of 3.1 and 3.2 (written and wired, never run). Next: 3.3.
- For 3.2 (iPhone): every iPhone test build has the stand-ins 'gymNote' and 'joinProof' (ios.yml), so mettleup://qa-gym-note and qa-plan?find=found work with no line in TRIAL_SWITCHES and the trial need not run alone. Look at ios-sub-join-gym.yaml for the join (its number may be fixed: this flow uses its own, 9876500137) and at ios-sub-open-prompt.yaml for the "Open" question after a link.
- For 3.2, each place that a new iPhone trial name goes is in `git show c34813cd9` (ios-r1131-gym): in ios.yml the description of `only`, TRIAL_NAMES, the "join" group, trial_only, the step, and the outcome lists at the end; flows_to_check.py, whole-run-allowlist.json, and the counts in test_r874_test_guards.py and test_tryout_ios.py. land.py, tryout_plan.py and test_ios_switches.py are only for a trial that runs alone.
- For 3.2: the buttons "+" of a routine share the id `routines-button-2`, the folder's three dots `workout-routines-press`; the flow of 3.1 taps them by id and words together. An iPhone reads the folder's row as one label.
- No type check ran on 1.1 to 2.2. Read its first cloud run before anything else.
- The link is `mettleup://qa-gym-note?step=<n>` (src/tracker/services/qaGymNote.ts); the member must be in a gym first. The exercise that step=2 adds reads "Barbell Squat". On an iPhone step=2 opens the Workout tab by itself.
- step=3: the message in Messages is "QA gym news", its pop-up `gym-notice-qa`. The trainer's pop-up `trainer-reply-qa` reads "QA answer from my trainer"; "QA question to my trainer" on "Message your gym" proves that this page's read has ended. Wait for it, then look at the phone's list.
- That question shows only when the live gym answers both `readAskChoices` and `readAskQuestions` (GymTalkScreen.tsx `fetchAll`). When it does not come in the try-out, the member of the flow may not ask a trainer: look there first.
- The Android pop-ups need the notification permission. Look at how part u501 and part un in run-device-qa.sh give it.
- `setAskQuestionForQa` and the stand-in list are in both test builds; test/onboarding/r1057SignIn.test.ts holds the iPhone list word for word.
- The laptop's stand-in runner cannot run test/shop/gymWod.test.ts, test/tracker/auditPhase5Fixes.test.ts, test/library/r702-plans-at-limit.test.ts and test/plan/r729ExerciseLimit.test.ts at all, and fails 1 to 3 tests of test/shop/gymTalk.test.ts, r505AskPlan.test.ts, trainerJoinDay.test.ts and test/plan/r721RoutineLimit.test.ts for its own reasons; read them in the cloud run.
- After 3.1 and 3.2, before the last commit: changed_words_guard.py and flows_to_check.py --gate, both against the merge-base with origin/main. They did not run yet for 1.7 to 2.2.
- For 4.x: r1136Alerts.test.ts uses the real restCard.ts, workoutAlerts.ts and workout store. Its one mock stands for react-native, async-storage and the expo parts together (any other name throws when it is called); the phone's OS is 'test' while the files load and 'android' from beforeEach on. `setRestNativeForTest(null)` = no native part.
- For 5.2 (iPhone): the Undo button reads "Undo: Set removed", not "Undo".
