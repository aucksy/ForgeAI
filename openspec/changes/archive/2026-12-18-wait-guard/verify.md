# Verify: wait-guard (R-1073)

Fresh verify agent, 18 Dec 2026, on main d0b8de21f (worktree wt-c8, clean). Judged from the code, the tests and the
files, not from the plan's own notes.

Local test run (from scripts/ci): `python -m unittest -v test_land test_test_faults` -> `Ran 109 tests in 21.190s`,
last line `OK` (0 skipped: `CommittedLog.test_every_lock_commit_is_a_real_check` ran, the worktree has git history).
Cloud: branch CI run 50079835639 passed on the tested commit (ci.yml runs test_test_faults.py, test_prepush_fast.py,
test_release_preflight.py and test_land.py); landing robot run 50133955178 printed
"land/wait-guard: LANDED main 79a327b3b117 -> d0b8de21f754".

Live hold: before 2026-12-18 18:30 UTC no owed lock is overdue (replay.txt: "2026-12-18: 0/0"), so a live
"fault-log lock" line from the robot cannot be seen yet; the scenarios that need one rest on the tests below.

## Scenarios (23)

| # | Scenario | Built | Proof | Result |
|---|----------|-------|-------|--------|
| 1 | a row due 18 Dec | yes | `test_test_faults.py OwedLocksExpire.test_due_is_seven_days_from_the_row_or_the_fair_start` and `OwedLocksExpire.test_overdue_only_after_the_due_day` (a row before the fair start is due 2026-12-18: not overdue on 12-18, overdue on 12-19); `today_ist()` is UTC + 5:30, so 19 Dec starts 18 Dec 18:30 UTC; replay.txt line 2: "TF-070 due 2026-12-18 (phone)" (TF-070 is dated 2026-12-11, lock owed:R-932) | PASS |
| 2 | still works: a release branch lands | yes | `test_land.py OwedLocksHoldOnlyWhatTheyTouch.test_release_branches_and_red_main_fixes_still_land` (land/release-0.86.0, overdue row, phone file: None); `OwedLocksHoldLanding.test_release_and_red_main_fixes_are_never_held` | PASS |
| 3 | still works: a red-main fix lands | yes | `test_land.py OwedLocksHoldOnlyWhatTheyTouch.test_release_branches_and_red_main_fixes_still_land` (tip "Fixes red: 4812345": None); `OwedLocksHoldLanding.test_release_and_red_main_fixes_are_never_held` | PASS |
| 4 | still works: a branch that builds an overdue lock lands | yes | `test_land.py OwedLocksHoldOnlyWhatTheyTouch.test_building_any_overdue_lock_still_lands` (branch log gives one of two overdue rows a lock commit, changes a phone file: None); `OwedLocksHoldLanding.test_a_branch_that_builds_an_overdue_lock_lands` | PASS |
| 5 | the areas of the real rows | yes | `test_test_faults.py LockAreas.test_phone_workflows_give_the_phone_area`, `LockAreas.test_other_test_faults_give_the_tests_area`, `LockAreas.test_cards_checks_and_causes_with_no_area` (same cause and workflow as the real rows); docs/qa/test-faults.jsonl: TF-071 qa-device.yml test-expects-old-words, TF-097 ci.yml fixture-fixed-date, TF-099 ios-release.yml card-paperwork; replay.txt line 2: "TF-071 ... (phone)", "TF-097 ... (tests)" | PASS |
| 6 | the phone area keeps up with the robot's phone folders | yes | `test_land.py OwedLocksHoldOnlyWhatTheyTouch.test_the_phone_area_covers_every_folder_the_robot_runs_phone_tests_for` (loops over land.PHONE_DIRS) | PASS |
| 7 | robot tests are not in the tests area | yes | `test_test_faults.py LockAreas.test_in_area_reads_one_file` (in_area("tests", "scripts/ci/test_land.py") is False) | PASS |
| 8 | a phone-test lock holds a branch that changes app code or phone tests | yes | `test_land.py OwedLocksHoldOnlyWhatTheyTouch.test_a_phone_test_lock_holds_a_branch_that_changes_app_code_or_phone_tests` (all 5 spec paths plus run-device-qa.sh; line names the row, "app code or phone tests" and the due day); "held: 1 fault-log lock(s) owed past 7 days touch this branch" wording in land.py owed_hold and `test_only_the_rows_that_touch_the_branch_are_named` | PASS |
| 9 | a phone-test lock lets other work land | yes | `test_land.py OwedLocksHoldOnlyWhatTheyTouch.test_a_phone_test_lock_lets_other_work_land` (scripts/ci, .github/workflows, deploy/panel/worker.js, docs, openspec, empty list: None) | PASS |
| 10 | an iPhone fault holds both phone-test folders | yes | `test_land.py OwedLocksHoldOnlyWhatTheyTouch.test_an_iphone_row_holds_both_phone_test_folders` (ios.yml flow-timing: both exact spec paths held) | PASS |
| 11 | a unit-test lock holds branches that change app or server code or a JS test | yes | `test_land.py OwedLocksHoldOnlyWhatTheyTouch.test_a_unit_test_lock_holds_branches_that_change_app_server_or_test_code` (the 4 spec paths held; scripts/ci/land.py + test_land.py lands) | PASS |
| 12 | a card lock holds branches that change a card | yes | `test_land.py OwedLocksHoldOnlyWhatTheyTouch.test_a_card_lock_holds_branches_that_change_a_card` | PASS |
| 13 | a checker lock holds branches that change checks | yes | `test_land.py OwedLocksHoldOnlyWhatTheyTouch.test_a_checker_lock_holds_branches_that_change_checks` (3 spec paths held; apps/mobile/src and docs/qa/test-faults.jsonl land) | PASS |
| 14 | a cause with no area still holds every branch | yes | `test_land.py OwedLocksHoldOnlyWhatTheyTouch.test_a_cause_with_no_area_still_holds_every_branch` (the 4 causes, docs-only branch held); `test_test_faults.py LockAreas.test_holds_reads_the_branch_files` (app-bug holds an empty list) | PASS |
| 15 | files not known keep the old rule | yes | paths None: `test_land.py OwedLocksHoldOnlyWhatTheyTouch.test_files_not_known_hold_as_the_old_rule`; git diff fails: `OwedLocksHoldOnlyWhatTheyTouch.test_a_failed_file_list_holds_as_the_old_rule`; no merge base: land.py state() passes `None` when the merge base is empty (code read, no own test) | PASS |
| 16 | the robot passes the branch's own files | yes | `test_land.py OwedLocksHoldOnlyWhatTheyTouch.test_state_hands_the_branch_own_files_to_the_hold` (state() hands `git diff --name-only <merge-base> <head>` to owed_hold) | PASS |
| 17 | the replay on the real branches | yes | replay.txt last line: "held old/new: 2026-12-18: 0/0; 2026-12-19: 19/8; 2026-12-20: 19/8; 2026-12-21: 19/8; 2026-12-23: 19/8; 2026-12-25: 18/7"; every row held under the new rule has phone touch above 0, every row it lets land has phone 0 and tests 0; build/replay_hold.py calls land.owed_hold itself (old: paths None; new: the branch's own files); replay.txt is on main at d0b8de21f, landed by robot run 50133955178 | PASS |
| 18 | the log stays valid | yes | `test_test_faults.py CommittedLog.test_the_committed_log_is_valid` and `CommittedLog.test_every_lock_commit_is_a_real_check` (ran, not skipped: lock commits ad982cbdc and 1ced2e0fd exist and change checks) on the clean HEAD d0b8de21f; branch CI run 50079835639 | PASS |
| 19 | TF-070 and TF-097 stay owed | yes | docs/qa/test-faults.jsonl at d0b8de21f: TF-070 lock "owed:R-932", TF-097 lock "owed:R-1048"; replay.txt line 2 lists both as owed; the committed log passed `test_test_faults.py` CommittedLog in CI run 50121697206 on d0b8de21f | PASS |
| 20 | the branch lands before the deadline | yes | landing robot run 50133955178: "land/wait-guard: LANDED main 79a327b3b117 -> d0b8de21f754" (commits dated 2026-12-17 18:05 UTC); replay.txt "2026-12-18: 0/0" (nothing overdue under either rule) | PASS |
| 21 | still works: the release check prints the fault report | yes | release_preflight.py fault_log_check prints `tf.report(...)`; test_faults.report keeps "OWED: <id> (<cause>) lock owed by <card>, due <day>" and adds the OVERDUE area text; `test_test_faults.py LockAreas.test_report_says_which_branches_an_overdue_lock_holds`; test_release_preflight.py green in CI run 50079835639 | PASS |
| 22 | still works: the pre-push hook | yes | land.LAND_PREFIX, land.is_release_branch and land.FIXES_RED_RE unchanged in land.py; test_prepush_fast.py green in branch CI run 50079835639 (not run locally: only two test files allowed here) | PASS |
| 23 | still works: the robot's other rules | yes | `python -m unittest test_land test_test_faults`: Ran 109 tests, OK (landing, rebasing, paperwork drift, phones before landing, direct-check classes all ok); land.yml self-test on robot run 50133955178 | PASS |

**Result: 23 PASS, no failures.**

## Other checks

- Tasks: 9 of 14 ticked. 3.1 is met by robot run 50133955178 (LANDED line) but not yet ticked; 3.2 needs a robot
  run after 18 Dec 18:30 UTC; 3.3 is this file; 3.4 (card done) and 3.5 (archive) follow it.
- Design D1 to D4 followed in code (land.py owed_hold and state(), test_faults.py lock_area / in_area / holds, the
  fault log, build/replay_hold.py). docs/LANDING.md states the area rule ("wait-guard, 17 Dec 2026"); test_faults.py
  `overdue` prints "; it holds land branches that change <area>".
- Suggestion (not a fail): state() reads the branch's files with `git diff --name-only` without `--no-renames`, so a
  file moved OUT of an area shows only its new path and would not hold. phones_state() reads files the same way
  (design D2 says so), so the two agree; adding `--no-renames` to both would close the edge.
