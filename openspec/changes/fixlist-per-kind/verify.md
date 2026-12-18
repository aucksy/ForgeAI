# Verify: fixlist-per-kind (R-1075)

Verified 18 Dec 2026 by a helper that did not build the change (openspec-verify-change style), on origin/main
c4665a3 (code landed in 2f9521d and 3e313b3; first fill c4665a3).

## How it was checked

- Completeness: specs/fix-list-kinds/spec.md has 40 scenarios; verify-map.md has 40 rows (41 "| " lines minus the
  header); every scenario name below matches a spec scenario (script check, 0 unmatched).
- Every test the map names exists on main: each `test_...` name is a `def` in scripts/ci/test_fix_me.py,
  test_phone_gate.py or test_deploy_gate.py (0 missing); classes PerKind, KindReaders, KindRecords (test_fix_me.py),
  FixListKinds (test_phone_gate.py), PanelFixList (test_deploy_gate.py) are present.
- The tests run green on main: CI run 50234307780 (head 18177cd, holds the change), job `check` steps "No Gaps card
  check" (runs test_deploy_gate.py) and "Release-speed scripts and the release-ready count (R-898)" (runs
  test_fix_me.py and test_phone_gate.py): success. Landed commit 3e313b3: CI run 50163324230 success.
  Locally: `python -m unittest scripts/ci/test_deploy_gate.py` Ran 9 tests, OK.
- Live: task 1.4 replay (17 Dec) and task 3.1 first fill (18 Dec): three sweeps, iPhone 16 runs all read, panel 211
  runs read 60 + 60 + 31, no "could not read" line, each "exit 0"; report header "Fix-me list (admin panel) (" with one
  entry; the Android part keeps its words.
- Correctness and coherence: the build followed design.md Appendix A unchanged (build notes 1.2, 1.3); the two
  "Open from build" items are words only (comments say "on main") and the card's gate names; neither changes behaviour.

## Scenarios

| Scenario | Built in | Proof | Result |
|---|---|---|---|
| still works: the Android record after a phone-test run | scripts/ci/fix_me.py | test_fix_me.py (every class of change 5 runs unchanged: RealLabels and the rest); PerKind.test_rows_written_before_this_change_are_android. | PASS |
| still works: the Android words at the release | scripts/ci/fix_me.py, scripts/ci/phone_gate.py | PerKind.test_the_android_words_stay_the_same; FixListKinds.test_the_android_release_reads_only_the_android_part. | PASS |
| rows written before this change | scripts/ci/fix_me.py | PerKind.test_rows_written_before_this_change_are_android; test_release_speed.py OK (task 1.3). | PASS |
| the same flow file on two platforms | scripts/ci/fix_me.py | PerKind.test_the_same_flow_file_on_two_platforms_counts_apart. | PASS |
| an unprotected iPhone flow passes on its second try | scripts/ci/fix_me.py | PerKind.test_an_unprotected_iphone_flow_joins_the_list_and_leaves_after_five_green_days. | PASS |
| a robot trial on a land/ branch | scripts/ci/fix_me.py | KindRecords.test_only_main_and_land_branches_are_read; task 1.4 replay (land/ iPhone runs). | PASS |
| a protected iPhone flow passes on its second try | scripts/ci/fix_me.py | PerKind.test_an_iphone_flow_is_protected_by_the_same_area_map_as_android; KindRecords.test_an_iphone_run_records_its_flaky_flow_and_counts_green_groups. | PASS |
| a protected iPhone flow is flaky twice in 7 days | scripts/ci/fix_me.py | PerKind.test_an_iphone_flow_is_protected_by_the_same_area_map_as_android (iPhone block; no Android block). | PASS |
| the build job failed | scripts/ci/fix_me.py | KindRecords.test_an_iphone_run_whose_build_failed_is_read_and_changes_nothing; task 1.4 replay (run 50024339001). | PASS |
| a group was cancelled before it started | scripts/ci/fix_me.py | KindRecords.test_a_group_cancelled_before_it_started_is_skipped. | PASS |
| the verdict line and the FLAKY lines disagree | scripts/ci/fix_me.py | KindRecords.test_a_group_whose_verdict_and_flaky_lines_disagree_stops_the_read. | PASS |
| a log cannot be read | scripts/ci/fix_me.py | KindRecords.test_a_log_it_cannot_read_names_the_run. | PASS |
| a panel test passes on its second try on main | scripts/ci/fix_me.py | KindReaders.test_the_panel_reader_reads_the_real_lines, test_the_panel_reader_reads_what_playwright_flaky_prints. | PASS |
| the admin journeys run in three jobs | scripts/ci/fix_me.py | KindRecords.test_a_build_check_in_three_parts_records_flaky_tests_and_green_days. | PASS |
| still works: the one-job layout of today | scripts/ci/fix_me.py | KindRecords.test_the_old_one_job_layout_is_read_too; task 1.4 replay (build checks on main). | PASS |
| a light build check | scripts/ci/fix_me.py | KindRecords.test_a_light_build_check_is_read_and_changes_nothing; task 1.4 replay. | PASS |
| the panel count does not match | scripts/ci/fix_me.py | KindRecords.test_a_panel_count_that_does_not_match_stops_the_read. | PASS |
| a run on another branch | scripts/ci/fix_me.py | KindRecords.test_only_main_and_land_branches_are_read. | PASS |
| a re-run of a run | scripts/ci/fix_me.py | KindRecords.test_only_main_and_land_branches_are_read (try 2 read as "40.2"); PerKind.test_a_new_flaky_run_clears_the_green_days (the same run read again keeps the green days). | PASS |
| five green days | scripts/ci/fix_me.py | PerKind.test_an_unprotected_iphone_flow_joins_the_list_and_leaves_after_five_green_days. | PASS |
| two green runs on one day | scripts/ci/fix_me.py | PerKind.test_an_unprotected_iphone_flow_joins_the_list_and_leaves_after_five_green_days. | PASS |
| a run that started before the last FLAKY run | scripts/ci/fix_me.py | PerKind.test_an_unprotected_iphone_flow_joins_the_list_and_leaves_after_five_green_days. | PASS |
| flaky again | scripts/ci/fix_me.py | PerKind.test_a_new_flaky_run_clears_the_green_days. | PASS |
| red or re-run admin journeys | scripts/ci/fix_me.py | KindRecords.test_red_or_rerun_admin_journeys_give_no_green_day. | PASS |
| still works: Android nights | scripts/ci/fix_me.py | PerKind.test_phone_nights_never_touch_iphone_or_panel_rows. | PASS |
| a run started by the workflow key | scripts/ci/fix_me.py | KindRecords.test_the_sweep_reads_each_kind_oldest_first_and_names_a_run_it_cannot_read; task 3.2 (scheduled sweep log). Live half (first scheduled sweep after the first fill) waits for task 3.2. | PASS |
| a run the sweep cannot read | scripts/ci/fix_me.py | KindRecords.test_the_sweep_reads_each_kind_oldest_first_and_names_a_run_it_cannot_read (unread kept, report line). | PASS |
| two jobs push at once | scripts/ci/fix_me.py, .github/workflows/fix-me.yml | KindRecords.test_the_sweep_job_runs_every_two_hours_and_ends_red_when_a_read_failed (reset to origin/main before each sweep try; no concurrency group). | PASS |
| an iPhone run from before the second-try lines | scripts/ci/fix_me.py | KindRecords.test_the_sweep_reads_each_kind_oldest_first_and_names_a_run_it_cannot_read (asks from 2026-12-17). | PASS |
| still works: landing while the sweep commits | scripts/ci/fix_me.py, .github/workflows/fix-me.yml | KindRecords.test_the_sweep_job_runs_every_two_hours_and_ends_red_when_a_read_failed (ci_scope.is_paper); test_land.py test_green_main_moved_by_paper_lands_after_rebase. | PASS |
| still works: change 7b's start of the record job | .github/workflows/fix-me.yml | task 1.3 ("edited .github/workflows/fix-me.yml") and task 1.5; design.md Appendix A (both orders). | PASS |
| a flaky panel test never stops the app release | scripts/ci/fix_me.py, scripts/ci/deploy_gate.py | PerKind.test_a_flaky_panel_test_never_blocks_the_app_release; PanelFixList.test_only_an_old_panel_entry_stops_the_panel_deploy. | PASS |
| an old iPhone entry stops TestFlight only | scripts/ci/fix_me.py, scripts/ci/phone_gate.py | FixListKinds.test_testflight_reads_only_the_iphone_part, test_an_old_iphone_entry_stops_the_testflight_upload; PerKind.test_each_release_check_reads_only_its_own_kind. | PASS |
| the stop says the way out | scripts/ci/phone_gate.py, scripts/ci/deploy_gate.py | FixListKinds.test_testflight_reads_only_the_iphone_part; PanelFixList.test_only_an_old_panel_entry_stops_the_panel_deploy. | PASS |
| the iPhone part shows its protected reds | scripts/ci/fix_me.py | PerKind.test_the_report_shows_protected_iphone_reds_and_runs_not_read. | PASS |
| a new panel entry | scripts/ci/deploy_gate.py | PanelFixList.test_a_new_panel_entry_shows_but_does_not_stop_the_deploy. | PASS |
| the panel deploy cannot read the list | scripts/ci/deploy_gate.py | PanelFixList.test_a_list_it_cannot_read_stops_the_deploy. | PASS |
| still works: the TestFlight upload with no iPhone entry | scripts/ci/phone_gate.py | FixListKinds.test_an_old_iphone_entry_stops_the_testflight_upload (first half), test_testflight_reads_only_the_iphone_part. | PASS |
| still works: hq and gate deploys | scripts/ci/deploy_gate.py | PanelFixList.test_only_the_panel_deploy_reads_the_fix_list_from_origin_main. | PASS |
| the other side: who is told | scripts/ci/phone_gate.py, scripts/ci/deploy_gate.py | FixListKinds.test_testflight_reads_only_the_iphone_part (the "::error::iPhone: " line); PanelFixList.test_only_an_old_panel_entry_stops_the_panel_deploy; task 3.3. | PASS |

## Result

40 of 40 scenarios PASS. Open: task 3.2 (the first scheduled fix-me.yml sweep after the first fill, read-only check
of its log) and task 4.2 (F406 line 6 on the tracker, owner side). Warning (not a failure): fix-me.yml's schedule
'41 */2' gave only one scheduled run on 18 Dec up to 06:13 UTC (01:43); GitHub dropped or delayed the 03:41 and
05:41 starts, so task 3.2 may wait longer than two hours.
